import { onRateButtonUse } from "@/lib/auto-like/rate-button-use";
import {
  getIsFreshMountAllowed,
  getIsUnmountRequired,
  resolveIsOwnVideo,
  sharedState,
  stopAutoLiking,
  syncAutoLikeThreshold,
  watchMountState
} from "@/lib/auto-like/states.svelte";
import { clearWatchedPercentage, getWatchedSeconds, saveWatchedPercentage } from "@/lib/auto-like/watch-progress";
import { onAutoLikeStopped } from "@/lib/auto-like/ytr-auto-like-stop";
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
  Surface,
  YoutubePathname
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

    const [isAutoLike] = await Promise.all([settings.isAutoLike.read(), syncAutoLikeThreshold()]);
    window.ytrAutoLikeEnabled = isAutoLike;
    sharedState.isAutoLikeEnabled = isAutoLike;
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

      // A paused video fires no timeupdate, so page changes retry until the player answers
      if (location.pathname === YoutubePathname.WATCH) {
        void resolveIsOwnVideo();
      }

      syncUi();
    }).observe(document, OBSERVER_OPTIONS);

    settings.isAutoLike.watch(isAutoLikeUpdated => {
      window.ytrAutoLikeEnabled = isAutoLikeUpdated;
      sharedState.isAutoLikeEnabled = window.ytrAutoLikeEnabled;
    });

    onAutoLikeStopped(() => {
      stopAutoLiking();
      void clearWatchedPercentage();
    });

    document.addEventListener(
      "timeupdate",
      async event => {
        handleIfNavigated();
        void resolveIsOwnVideo();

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

        // Own uploads never count, and neither does a video whose owner is still unknown
        if (sharedState.isLiveOrPremiere || sharedState.isOwnVideo !== false) {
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
            sharedState.isRatingResolved &&
            sharedState.percentageWatched >= sharedState.autoLikeThreshold &&
            !sharedState.isLiveOrPremiere &&
            !sharedState.isUserInteracted &&
            !sharedState.isRatedInitially &&
            !sharedState.isCurrentlyRated;
          if (isAutoLikeTriggered) {
            // The API fallback changes nothing on the page, so finish here instead of waiting to see a rating
            stopAutoLiking();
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
        stopAutoLiking();
        void clearWatchedPercentage();
      }
    });
  }
});
