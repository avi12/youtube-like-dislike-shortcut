import { getIsOwnVideo } from "@/lib/auto-like/ytr-own-video";
import { SubscriptionDecision } from "@/lib/auto-like/ytr-subscription-signal";
import { settings } from "@/lib/settings/settings";
import { initial } from "@/lib/shared/utils-initials";

interface SharedState {
  percentageWatched: number;
  lastTimeUpdate: number;
  isUserInteracted: boolean;
  isRatingResolved: boolean;
  isRatedInitially: boolean;
  isCurrentlyRated: boolean;
  isAdPlaying: boolean;
  isAdInitiallyPlaying: boolean;
  isLiveOrPremiere: boolean;
  isShorts: boolean;
  isAutoLikeEnabled: boolean;
  autoLikeThreshold: number;
  isOwnVideo: boolean | undefined;
  isSurfaceEnabled: boolean;
  subscriptionDecision: SubscriptionDecision | undefined;
  hasMountedForCurrentNav: boolean;
  lastHref: string;
}

export const sharedState: SharedState = $state({
  percentageWatched: 0,
  lastTimeUpdate: 0,
  isUserInteracted: false,
  isRatingResolved: false,
  isRatedInitially: false,
  isCurrentlyRated: false,
  isAdPlaying: false,
  isAdInitiallyPlaying: false,
  isLiveOrPremiere: false,
  isShorts: false,
  isAutoLikeEnabled: false,
  autoLikeThreshold: initial.autoLikeThreshold,
  isOwnVideo: undefined,
  isSurfaceEnabled: true,
  subscriptionDecision: undefined,
  hasMountedForCurrentNav: false,
  lastHref: ""
});

export async function syncAutoLikeThreshold() {
  settings.autoLikeThreshold.watch(threshold => {
    sharedState.autoLikeThreshold = threshold;
  });
  sharedState.autoLikeThreshold = await settings.autoLikeThreshold.read();
}

export async function resolveIsOwnVideo() {
  if (sharedState.isOwnVideo !== undefined) {
    return;
  }

  const hrefWhenAsked = location.href;
  const isOwnVideo = await getIsOwnVideo();
  const isSameVideo = location.href === hrefWhenAsked;
  if (isSameVideo) {
    sharedState.isOwnVideo = isOwnVideo;
  }
}

// Ends counting for the current video, however it got rated or unrated
export function stopAutoLiking() {
  sharedState.isUserInteracted = true;
  window.ytrUserInteracted = true;
}

export function getIsAutoLikePending() {
  const { isUserInteracted, isRatedInitially, isCurrentlyRated } = sharedState;
  return !isUserInteracted && !isRatedInitially && !isCurrentlyRated;
}

export function getIsUnmountRequired() {
  if (!sharedState.isAutoLikeEnabled || !sharedState.isSurfaceEnabled) {
    return true;
  }

  if (sharedState.isShorts || sharedState.isLiveOrPremiere || sharedState.isOwnVideo) {
    return true;
  }

  if (sharedState.subscriptionDecision === SubscriptionDecision.CLAIMED) {
    return true;
  }

  if (sharedState.isCurrentlyRated && !sharedState.isUserInteracted) {
    return true;
  }

  return sharedState.isAdInitiallyPlaying && sharedState.isAdPlaying;
}

export function getIsFreshMountAllowed() {
  if (getIsUnmountRequired()) {
    return false;
  }

  const isVideoResolved = sharedState.isRatingResolved && sharedState.isOwnVideo === false;
  return isVideoResolved && getIsAutoLikePending();
}

export function watchMountState(syncUi: () => void) {
  return $effect.root(() => {
    $effect(syncUi);
  });
}
