import { mount, unmount } from "svelte";

import CsuiAutoLikePercent from "@/lib/auto-like/CsuiAutoLikePercent.svelte";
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
import { getWatchedSeconds } from "@/lib/auto-like/watch-progress";
import { onAutoLikeStopped } from "@/lib/auto-like/ytr-auto-like-stop";
import { getSubscriptionDecision, onSubscriptionDecision } from "@/lib/auto-like/ytr-subscription-signal";
import { getRatedButton, rateVideo } from "@/lib/rating/ytr-buttons";
import { YtrMessage, ytrMessenger } from "@/lib/rating/ytr-messaging";
import { settings } from "@/lib/settings/settings";
import { getIsCurrentSurfaceEnabled, watchIsCurrentSurfaceEnabled } from "@/lib/settings/surfaces";
import { isAnchorElement, isElement, isVideoElement } from "@/lib/shared/dom-guards";
import { DomAttribute, OBSERVER_OPTIONS, SELECTORS, UrlParam } from "@/lib/shared/utils-initials";
import { z } from "@/lib/shared/zod";

const PERCENT = 100;

let ratingWatchObserver: MutationObserver | null = null;
let trackSettleController: AbortController | null = null;
let isInitialRatingCheckPending = true;

function getIsAdPlaying() {
  return Boolean(document.querySelector(SELECTORS.AD_SHOWING_MUSIC));
}

// The whole queue streams through one MediaSource, so the video element keeps the same
// currentSrc and keeps its clock running across an automatic track change. Only the player
// itself knows which track started, pushed over from the main world by ytr-rate-context
let playerVideoId = "";

function getTrackVideoId() {
  if (playerVideoId) {
    return playerVideoId;
  }

  const elTrackLink = document.querySelector(SELECTORS.TRACK_LINK_MUSIC);
  if (!isAnchorElement(elTrackLink)) {
    return "";
  }

  return new URLSearchParams(elTrackLink.search).get(UrlParam.VIDEO_ID) ?? "";
}

function getTrackDuration() {
  const elProgressBar = document.querySelector(SELECTORS.PROGRESS_BAR_MUSIC);
  const seconds =
    elProgressBar?.getAttribute(DomAttribute.ARIA_VALUE_MAX) ?? elProgressBar?.getAttribute(DomAttribute.MAX);
  return Number(seconds);
}

function watchForInitialRating() {
  ratingWatchObserver?.disconnect();
  ratingWatchObserver = null;
  trackSettleController?.abort();
  trackSettleController = null;

  sharedState.percentageWatched = 0;
  sharedState.lastTimeUpdate = 0;
  sharedState.isUserInteracted = false;
  sharedState.isRatingResolved = false;
  sharedState.isRatedInitially = false;
  sharedState.isCurrentlyRated = false;
  sharedState.isOwnVideo = undefined;
  window.ytrUserInteracted = false;

  const anyButtonSelector = `${SELECTORS.TOGGLE_BUTTONS_MUSIC_VIDEO} button[${DomAttribute.ARIA_PRESSED}]`;

  function applyState() {
    const isUserInteracted = window.ytrUserInteracted;
    if (isUserInteracted) {
      sharedState.isUserInteracted = true;
    }

    const isRated = Boolean(getRatedButton());
    sharedState.isCurrentlyRated = isRated;

    if (!sharedState.isUserInteracted) {
      sharedState.isRatedInitially = isRated;
    }

    sharedState.isRatingResolved = true;
    void resolveIsOwnVideo();
  }

  ratingWatchObserver = new MutationObserver(mutations => {
    const isRelevant = mutations.some(
      mutation =>
        mutation.type === "childList" ||
        (mutation.type === "attributes" &&
          mutation.attributeName === DomAttribute.ARIA_PRESSED &&
          isElement(mutation.target) &&
          Boolean(mutation.target.closest(SELECTORS.TOGGLE_BUTTONS_MUSIC_VIDEO)))
    );
    const isButtonPresent = Boolean(document.querySelector(anyButtonSelector));
    if (!isRelevant || !isButtonPresent) {
      return;
    }

    applyState();
  });

  ratingWatchObserver.observe(document, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [DomAttribute.ARIA_PRESSED]
  });

  // The player bar rate buttons persist across tracks and keep the previous
  // track's rating until the new track's metadata loads, so wait for that to
  // settle before resolving instead of reading the stale buttons right away
  trackSettleController = new AbortController();
  document.addEventListener(
    "loadedmetadata",
    event => {
      if (isVideoElement(event.target)) {
        applyState();
      }
    },
    {
      capture: true,
      signal: trackSettleController.signal
    }
  );

  const isButtonPresentInitially = Boolean(document.querySelector(anyButtonSelector));
  if (isInitialRatingCheckPending && isButtonPresentInitially) {
    applyState();
  }

  isInitialRatingCheckPending = false;
}

export default defineContentScript({
  matches: ["https://music.youtube.com/*"],
  cssInjectionMode: "ui",
  async main(ctx) {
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

    let isMounting = false;
    let activeShadowUi: Awaited<ReturnType<typeof createShadowRootUi>> | null = null;
    const elementNameToInject = "ytr-percentage-music";

    watchForInitialRating();

    async function mountUi() {
      const isAlreadyMounted = Boolean(document.querySelector(elementNameToInject));
      const isMountSkipped = isMounting || isAlreadyMounted;
      if (isMountSkipped) {
        return;
      }

      const elContainer = document.querySelector<HTMLElement>(SELECTORS.TOGGLE_BUTTONS_MUSIC_VIDEO);
      if (!elContainer) {
        return;
      }

      const isTimeInfoBeforeButtons = Boolean(
        elContainer.parentElement?.previousElementSibling?.matches(SELECTORS.TIME_INFO_MUSIC)
      );
      const append = isTimeInfoBeforeButtons ? "before" : "after";
      isMounting = true;
      activeShadowUi = await createShadowRootUi(ctx, {
        name: elementNameToInject,
        position: "inline",
        append,
        anchor: elContainer,
        onMount(elContainer) {
          return mount(CsuiAutoLikePercent, { target: elContainer });
        },
        onRemove(app) {
          if (app) {
            void unmount(app);
          }
        }
      });
      activeShadowUi.mount();
      activeShadowUi.shadowHost.dataset.append = append;
      isMounting = false;
    }

    function unmountUi() {
      activeShadowUi?.remove();
      activeShadowUi = null;
    }

    function resetForNewTrack() {
      sharedState.hasMountedForCurrentNav = false;
      sharedState.subscriptionDecision = undefined;
      unmountUi();
      watchForInitialRating();
    }

    let lastTrackVideoId = getTrackVideoId();
    function handleIfTrackChanged() {
      const isAdPlaying = getIsAdPlaying();
      if (isAdPlaying) {
        return;
      }

      const trackVideoId = getTrackVideoId();
      const isSameTrack = !trackVideoId || trackVideoId === lastTrackVideoId;
      if (isSameTrack) {
        return;
      }

      lastTrackVideoId = trackVideoId;
      resetForNewTrack();
    }

    // The player's data-change event is the only prompt signal; the observer below re-checks
    // so a track that started behind an ad still resets once the ad is over
    ytrMessenger.onMessage(YtrMessage.TRACK_VIDEO_ID_CHANGED, ({ data }) => {
      playerVideoId = z.string().parse(data);
      handleIfTrackChanged();
    });

    function syncUi() {
      if (getIsUnmountRequired()) {
        unmountUi();
        return;
      }

      const isMountAllowed = sharedState.hasMountedForCurrentNav || getIsFreshMountAllowed();
      if (isMountAllowed) {
        sharedState.hasMountedForCurrentNav = true;
        void mountUi();
      }
    }

    watchMountState(syncUi);

    new MutationObserver(() => {
      handleIfTrackChanged();
      void resolveIsOwnVideo();
      syncUi();
    }).observe(document, OBSERVER_OPTIONS);

    settings.isAutoLike.watch(isAutoLikeUpdated => {
      window.ytrAutoLikeEnabled = isAutoLikeUpdated;
      sharedState.isAutoLikeEnabled = window.ytrAutoLikeEnabled;
    });

    onAutoLikeStopped(stopAutoLiking);

    document.addEventListener(
      "timeupdate",
      async event => {
        handleIfTrackChanged();
        void resolveIsOwnVideo();

        const isUserInteractedGlobal = window.ytrUserInteracted;
        if (isUserInteractedGlobal) {
          sharedState.isUserInteracted = true;
          return;
        }

        const { isRatedInitially, isUserInteracted } = sharedState;
        const isRatingFinalized = isRatedInitially || isUserInteracted;
        if (isRatingFinalized) {
          return;
        }

        const { target: elTarget } = event;
        const isTargetVideo = isVideoElement(elTarget);
        if (!isTargetVideo) {
          return;
        }

        const { currentTime } = elTarget;
        const duration = getTrackDuration();
        // Own uploads never count, and neither does a track whose owner is still unknown
        const isCountingSkipped = getIsAdPlaying() || sharedState.isOwnVideo !== false;
        if (isCountingSkipped) {
          sharedState.lastTimeUpdate = currentTime;
          return;
        }

        const isLastTimeUpdateSet = Boolean(sharedState.lastTimeUpdate);
        if (!isLastTimeUpdateSet) {
          sharedState.lastTimeUpdate = currentTime;
        }

        const watchedSeconds = getWatchedSeconds({
          previousTime: sharedState.lastTimeUpdate,
          currentTime,
          playbackRate: elTarget.playbackRate
        });
        const hasProgress = watchedSeconds > 0 && Boolean(duration);
        if (hasProgress) {
          sharedState.percentageWatched += (watchedSeconds / duration) * PERCENT;
          const isAutoLikeTriggered =
            window.ytrAutoLikeEnabled &&
            sharedState.isSurfaceEnabled &&
            sharedState.isRatingResolved &&
            sharedState.percentageWatched >= sharedState.autoLikeThreshold &&
            !sharedState.isUserInteracted &&
            !sharedState.isRatedInitially &&
            !sharedState.isCurrentlyRated;
          if (isAutoLikeTriggered) {
            // The API fallback changes nothing on the page, so finish here instead of waiting to see a rating
            stopAutoLiking();
            await rateVideo(true);
          }
        }

        sharedState.lastTimeUpdate = currentTime;
      },
      { capture: true }
    );

    onRateButtonUse({
      selector: SELECTORS.TOGGLE_BUTTONS_MUSIC_VIDEO,
      callback: stopAutoLiking
    });
  }
});
