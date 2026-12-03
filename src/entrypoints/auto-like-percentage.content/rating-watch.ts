import { resolveIsOwnVideo, sharedState } from "@/lib/auto-like/states.svelte";
import { clearWatchedPercentage, loadWatchedPercentage } from "@/lib/auto-like/watch-progress";
import { getRatedButton } from "@/lib/rating/ytr-buttons";
import { isElement } from "@/lib/shared/dom-guards";
import { DomAttribute, SELECTORS, YoutubeEvent } from "@/lib/shared/utils-initials";

let ratingWatchObserver: MutationObserver | null = null;
let navigateFinishController: AbortController | null = null;
let isInitialRatingCheckPending = true;

export function watchForInitialRating() {
  ratingWatchObserver?.disconnect();
  ratingWatchObserver = null;
  navigateFinishController?.abort();
  navigateFinishController = null;

  sharedState.isRatingResolved = false;
  sharedState.isRatedInitially = false;
  sharedState.isCurrentlyRated = false;
  sharedState.isOwnVideo = undefined;
  sharedState.isUserInteracted = false;
  sharedState.percentageWatched = 0;
  sharedState.lastTimeUpdate = 0;
  window.ytrUserInteracted = false;

  const hrefWhenStarted = location.href;
  void loadWatchedPercentage().then(savedPercentage => {
    const isSameVideo = location.href === hrefWhenStarted;
    if (isSameVideo) {
      sharedState.percentageWatched += savedPercentage;
    }
  });

  const containerSelector = `${SELECTORS.TOGGLE_BUTTONS_NORMAL_VIDEO}, ${SELECTORS.TOGGLE_BUTTONS_SHORTS_VIDEO}`;
  const anyButtonSelector = `:where(${containerSelector}) button[${DomAttribute.ARIA_PRESSED}]`;

  function applyState() {
    if (window.ytrUserInteracted) {
      sharedState.isUserInteracted = true;
    }

    const isRated = Boolean(getRatedButton());
    sharedState.isCurrentlyRated = isRated;

    if (!sharedState.isUserInteracted) {
      sharedState.isRatedInitially = isRated;
    }

    sharedState.isRatingResolved = true;
    void resolveIsOwnVideo();

    if (isRated || sharedState.isUserInteracted) {
      void clearWatchedPercentage();
    }
  }

  ratingWatchObserver = new MutationObserver(mutations => {
    const isRelevant = mutations.some(
      mutation =>
        mutation.type === "childList" ||
        (mutation.type === "attributes" &&
          mutation.attributeName === DomAttribute.ARIA_PRESSED &&
          isElement(mutation.target) &&
          Boolean(mutation.target.closest(containerSelector)))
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

  navigateFinishController = new AbortController();
  document.addEventListener(YoutubeEvent.NAVIGATE_FINISH, applyState, {
    once: true,
    signal: navigateFinishController.signal
  });

  const isButtonPresentInitially = Boolean(document.querySelector(anyButtonSelector));
  if (isInitialRatingCheckPending && isButtonPresentInitially) {
    applyState();
  }

  isInitialRatingCheckPending = false;
}
