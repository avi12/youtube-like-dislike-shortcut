import { onRateButtonUse } from "@/lib/auto-like/rate-button-use";
import {
  getIsFreshMountAllowed,
  getIsUnmountRequired,
  sharedState,
  watchMountState
} from "@/lib/auto-like/states.svelte";
import { clearWatchedPercentage, getWatchedSeconds, saveWatchedPercentage } from "@/lib/auto-like/watch-progress";
import { getSubscriptionDecision, onSubscriptionDecision } from "@/lib/auto-like/ytr-subscription-signal";
import { rateVideo } from "@/lib/rating/ytr-buttons";
import { settings } from "@/lib/settings/settings";
import { getIsCurrentSurfaceEnabled, watchIsCurrentSurfaceEnabled } from "@/lib/settings/surfaces";
import { isVideoElement } from "@/lib/shared/dom-guards";
import {
  getCurrentSurface,
  getVisibleElement,
  OBSERVER_OPTIONS,
  SELECTORS,
  Surface
} from "@/lib/shared/utils-initials";

import { mountUi, unmountUi } from "./counter-mounts";
import { watchForInitialRating } from "./rating-watch";

const PERCENT = 100;

function getIsAdPlaying() {
  return Boolean(document.querySelector(SELECTORS.AD_OVERLAY));
}

function getIsLiveOrPremiere() {
  return Boolean(getVisibleElement(SELECTORS.LIVE_BADGE));
}

export default defineContentScript({
  matches: ["https://www.youtube.com/*"],
  cssInjectionMode: "ui",
  async main(ctx) {
    sharedState.isShorts = getCurrentSurface() === Surface.SHORTS;
    sharedState.isLiveOrPremiere = getIsLiveOrPremiere();
    sharedState.isAdPlaying = getIsAdPlaying();
    sharedState.isAdInitiallyPlaying = sharedState.isAdPlaying;
    sharedState.lastHref = location.href;

    onSubscriptionDecision(decision => {
      sharedState.subscriptionDecision = decision;
    });
    sharedState.subscriptionDecision = getSubscriptionDecision();

    [window.ytrAutoLikeEnabled, window.ytrAutoLikeThreshold] = await Promise.all([
      settings.isAutoLike.read(),
      settings.autoLikeThreshold.read()
    ]);
    sharedState.isAutoLikeEnabled = window.ytrAutoLikeEnabled;
    sharedState.isSurfaceEnabled = await getIsCurrentSurfaceEnabled();
    watchIsCurrentSurfaceEnabled(isEnabled => {
      sharedState.isSurfaceEnabled = isEnabled;
    });

    watchForInitialRating();

    async function refreshIsSurfaceEnabled() {
      sharedState.isSurfaceEnabled = await getIsCurrentSurfaceEnabled();
    }

    function handleIfNavigated() {
      if (location.href === sharedState.lastHref) {
        return;
      }

      sharedState.lastHref = location.href;
      sharedState.hasMountedForCurrentNav = false;
      sharedState.isShorts = getCurrentSurface() === Surface.SHORTS;
      void refreshIsSurfaceEnabled();
      sharedState.isLiveOrPremiere = getIsLiveOrPremiere();
      sharedState.subscriptionDecision = undefined;
      unmountUi();
      watchForInitialRating();
    }

    function syncUi() {
      if (getIsUnmountRequired()) {
        unmountUi();
        return;
      }

      const isMountAllowed = sharedState.hasMountedForCurrentNav || getIsFreshMountAllowed();
      if (isMountAllowed) {
        sharedState.hasMountedForCurrentNav = true;
        void mountUi(ctx);
      }
    }

    watchMountState(syncUi);

    new MutationObserver(() => {
      handleIfNavigated();
      syncUi();
    }).observe(document, OBSERVER_OPTIONS);

    settings.isAutoLike.watch(isAutoLikeUpdated => {
      window.ytrAutoLikeEnabled = isAutoLikeUpdated;
      sharedState.isAutoLikeEnabled = window.ytrAutoLikeEnabled;
    });

    document.addEventListener(
      "timeupdate",
      async event => {
        handleIfNavigated();

        if (window.ytrUserInteracted) {
          sharedState.isUserInteracted = true;
          return;
        }

        sharedState.isAdPlaying = getIsAdPlaying();
        sharedState.isLiveOrPremiere = getIsLiveOrPremiere();
        const { isRatedInitially, isUserInteracted, isAdPlaying, isAdInitiallyPlaying } = sharedState;
        const isRatingFinalized = isRatedInitially || isUserInteracted;
        if (isRatingFinalized) {
          return;
        }

        const isInitialAdFinished = isAdInitiallyPlaying && !isAdPlaying;
        if (isInitialAdFinished) {
          sharedState.percentageWatched = 0;
          sharedState.isAdInitiallyPlaying = false;
        }

        const isImmediatePostNavigationAd = !isAdInitiallyPlaying && isAdPlaying && sharedState.percentageWatched === 0;
        if (isImmediatePostNavigationAd) {
          sharedState.isAdInitiallyPlaying = true;
          sharedState.percentageWatched = 0;
        }

        const { target: elTarget } = event;
        const isTargetVideo = isVideoElement(elTarget);
        if (!isTargetVideo) {
          return;
        }

        const { duration, currentTime } = elTarget;
        if (isAdPlaying) {
          sharedState.lastTimeUpdate = currentTime;
          return;
        }

        if (sharedState.isLiveOrPremiere) {
          sharedState.lastTimeUpdate = currentTime;
          return;
        }

        const isLastTimeUpdateSet = Boolean(sharedState.lastTimeUpdate);
        if (!isLastTimeUpdateSet) {
          sharedState.lastTimeUpdate = currentTime;
        }

        const previousTimeUpdate = sharedState.lastTimeUpdate;
        const watchedSeconds = getWatchedSeconds({
          previousTime: previousTimeUpdate,
          currentTime,
          playbackRate: elTarget.playbackRate
        });
        const isDurationUsable = Boolean(duration) && duration !== Infinity;
        const hasProgress = watchedSeconds > 0 && isDurationUsable;
        if (hasProgress) {
          sharedState.percentageWatched += (watchedSeconds / duration) * PERCENT;
          void saveWatchedPercentage(sharedState.percentageWatched);
          const isAutoLikeTriggered =
            window.ytrAutoLikeEnabled &&
            sharedState.isSurfaceEnabled &&
            sharedState.percentageWatched >= window.ytrAutoLikeThreshold &&
            !sharedState.isLiveOrPremiere &&
            !sharedState.isUserInteracted &&
            !sharedState.isRatedInitially &&
            !sharedState.isCurrentlyRated;
          if (isAutoLikeTriggered) {
            await rateVideo(true);
            await clearWatchedPercentage();
          }
        }

        sharedState.lastTimeUpdate = currentTime;
      },
      { capture: true }
    );

    onRateButtonUse({
      selector: `${SELECTORS.TOGGLE_BUTTONS_NORMAL_VIDEO}, ${SELECTORS.TOGGLE_BUTTONS_SHORTS_VIDEO}`,
      callback() {
        sharedState.isUserInteracted = true;
        window.ytrUserInteracted = true;
        void clearWatchedPercentage();
      }
    });
  }
});
