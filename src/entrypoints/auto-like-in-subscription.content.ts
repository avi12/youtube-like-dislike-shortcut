import { onAutoLikeStopped } from "@/lib/auto-like/ytr-auto-like-stop";
import { getIsOwnVideo } from "@/lib/auto-like/ytr-own-video";
import {
  announceSubscriptionDecision,
  resetSubscriptionDecision,
  SubscriptionDecision
} from "@/lib/auto-like/ytr-subscription-signal";
import { getIsInLibrary, getIsSubscribed, getRateButtons, getRatedButton, rateVideo } from "@/lib/rating/ytr-buttons";
import { settings } from "@/lib/settings/settings";
import { isElement } from "@/lib/shared/dom-guards";
import {
  addNavigationListener,
  DomAttribute,
  getCurrentSurface,
  getElementByMutationObserver,
  initial,
  OBSERVER_OPTIONS,
  SELECTORS,
  YoutubeHost
} from "@/lib/shared/utils-initials";

function getIsFollowing() {
  const { hostname } = location;
  return hostname === YoutubeHost.MUSIC ? getIsInLibrary() : getIsSubscribed();
}

function getFollowSelector() {
  const { hostname } = location;
  return hostname === YoutubeHost.MUSIC ? SELECTORS.BUTTON_FOLLOW_MUSIC : SELECTORS.BUTTON_SUBSCRIBE;
}

let lastUrl: string | undefined;
let lastTitle: string | undefined;
let isNavigationHandled = false;
let isUserSubscribeClickPending = false;
let isAutoLikeSubscribedChannels = initial.isAutoLikeSubscribedChannels;
let enabledSurfaces = initial.enabledSurfaces;

function getIsAutoLikeActive() {
  return isAutoLikeSubscribedChannels && enabledSurfaces[getCurrentSurface()];
}

async function autoLikeIfSubscribed(_?: MutationRecord[], observer?: MutationObserver) {
  if (isNavigationHandled) {
    observer?.disconnect();
    return true;
  }

  if (!getIsAutoLikeActive()) {
    announceSubscriptionDecision(SubscriptionDecision.RELEASED);
    observer?.disconnect();
    return true;
  }

  const { elLike } = getRateButtons();
  if (!elLike) {
    return false;
  }

  const elAlreadyRated = getRatedButton();
  if (elAlreadyRated) {
    announceSubscriptionDecision(SubscriptionDecision.RELEASED);
    isNavigationHandled = true;
    observer?.disconnect();
    return true;
  }

  const isFollowing = getIsFollowing();
  if (!isFollowing) {
    announceSubscriptionDecision(SubscriptionDecision.RELEASED);
    return false;
  }

  const hrefWhenAsked = location.href;
  const isOwnVideo = await getIsOwnVideo();
  const isNavigatedAway = location.href !== hrefWhenAsked;
  if (isNavigatedAway) {
    return false;
  }

  // Another observer may have settled this video while the player was answering
  if (isNavigationHandled) {
    observer?.disconnect();
    return true;
  }

  if (isOwnVideo === undefined) {
    return false;
  }

  if (isOwnVideo) {
    announceSubscriptionDecision(SubscriptionDecision.RELEASED);
    isNavigationHandled = true;
    observer?.disconnect();
    return true;
  }

  announceSubscriptionDecision(SubscriptionDecision.CLAIMED);
  isNavigationHandled = true;
  await rateVideo(true);
  observer?.disconnect();
  return true;
}

async function handleUserSubscribed() {
  if (!isUserSubscribeClickPending) {
    return;
  }

  const isFollowing = getIsFollowing();
  if (!isFollowing) {
    isUserSubscribeClickPending = false;
    return;
  }

  isUserSubscribeClickPending = false;

  if (isNavigationHandled) {
    return;
  }

  const elAlreadyRated = getRatedButton();
  if (elAlreadyRated) {
    isNavigationHandled = true;
    return;
  }

  isNavigationHandled = true;
  await rateVideo(true);
}

function stopForCurrentVideo() {
  isNavigationHandled = true;
  isUserSubscribeClickPending = false;
}

function markUserSubscribeClick(event: Event) {
  const { target: elTarget } = event;
  if (!isElement(elTarget)) {
    return;
  }

  const isInsideFollowButton = Boolean(elTarget.closest(getFollowSelector()));
  if (!isInsideFollowButton) {
    return;
  }

  isUserSubscribeClickPending = true;
}

async function addTemporaryBodyListener() {
  const { href } = location;
  const { title } = document;
  const isSameUrlOrTitle = lastUrl === href || lastTitle === title;
  if (isSameUrlOrTitle) {
    return;
  }

  lastUrl = href;
  lastTitle = title;
  isNavigationHandled = false;
  isUserSubscribeClickPending = false;
  resetSubscriptionDecision();

  if (!getIsAutoLikeActive()) {
    announceSubscriptionDecision(SubscriptionDecision.RELEASED);
    return;
  }

  const isLikedNow = await autoLikeIfSubscribed();
  if (isLikedNow) {
    return;
  }

  const navigationUrl = href;
  new MutationObserver(async (_, observer) => {
    const isUrlChanged = location.href !== navigationUrl;
    if (isUrlChanged) {
      observer.disconnect();
      return;
    }

    const isLikedAfterMutation = await autoLikeIfSubscribed();
    if (isLikedAfterMutation) {
      observer.disconnect();
    }
  }).observe(document, OBSERVER_OPTIONS);
}

function addStorageListener() {
  settings.isAutoLikeSubscribedChannels.watch(async isAutoLike => {
    isAutoLikeSubscribedChannels = isAutoLike;

    if (!isAutoLikeSubscribedChannels) {
      announceSubscriptionDecision(SubscriptionDecision.RELEASED);
      return;
    }

    await autoLikeIfSubscribed();
  });
}

async function addFollowButtonObserver() {
  const elFollowButton = await getElementByMutationObserver<HTMLButtonElement>(getFollowSelector());
  new MutationObserver(handleUserSubscribed).observe(elFollowButton, {
    attributes: true,
    attributeFilter: [DomAttribute.SUBSCRIBED]
  });
}

export default defineContentScript({
  matches: ["https://www.youtube.com/*", "https://music.youtube.com/*"],
  async main() {
    lastUrl = location.href;
    lastTitle = document.title;

    onAutoLikeStopped(stopForCurrentVideo);
    document.addEventListener("click", markUserSubscribeClick, { capture: true });
    document.addEventListener("keydown", markUserSubscribeClick, { capture: true });

    isAutoLikeSubscribedChannels = await settings.isAutoLikeSubscribedChannels.read();

    if (!isAutoLikeSubscribedChannels) {
      announceSubscriptionDecision(SubscriptionDecision.RELEASED);
    }

    enabledSurfaces = await settings.enabledSurfaces.read();
    settings.enabledSurfaces.watch(updatedSurfaces => {
      enabledSurfaces = updatedSurfaces;
    });
    addStorageListener();
    await addNavigationListener(addTemporaryBodyListener);
    await addFollowButtonObserver();

    if (!isAutoLikeSubscribedChannels) {
      return;
    }

    new MutationObserver(autoLikeIfSubscribed).observe(document, OBSERVER_OPTIONS);
  }
});
