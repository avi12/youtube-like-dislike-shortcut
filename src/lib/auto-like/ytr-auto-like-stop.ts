const AUTO_LIKE_STOP_EVENT = "ytr-auto-like-stop";

export function announceAutoLikeStopped() {
  document.dispatchEvent(new CustomEvent(AUTO_LIKE_STOP_EVENT));
}

export function onAutoLikeStopped(callback: () => void) {
  document.addEventListener(AUTO_LIKE_STOP_EVENT, callback);
}
