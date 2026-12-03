import { createIconElement, svgs } from "@/lib/rating/icons";
import { isHtmlElement } from "@/lib/shared/dom-guards";
import { type Rating } from "@/lib/shared/types";
import { SELECTORS } from "@/lib/shared/utils-initials";

import "@/lib/rating/ytr-bezel.css";

const FALLBACK_BEZEL_CLASS = "ytr-fallback-bezel";
const PLAY_BUTTON_SELECTORS = [".ytp-play-button", ".player-control-play-pause-icon"];
const DEFAULT_PLAY_BUTTON_SIZE = 40;
const BEZEL_CIRCLE_TO_ICON_RATIO = 1.44;
const MAX_Z_INDEX = 2147483647;

function getPlayButtonIconSize() {
  for (const selector of PLAY_BUTTON_SELECTORS) {
    const elPlayButton = document.querySelector<HTMLElement>(selector);
    const measured = elPlayButton?.offsetHeight ?? 0;
    if (measured > 0) {
      return measured;
    }
  }
  return DEFAULT_PLAY_BUTTON_SIZE;
}

function getBezelHost() {
  return isHtmlElement(document.fullscreenElement) ? document.fullscreenElement : document.body;
}

export function showRateBezel({ rating, isRated }: { rating: Rating; isRated: boolean }) {
  const elPlayer = document.querySelector<HTMLElement>(SELECTORS.MOVIE_PLAYER);
  if (!elPlayer) {
    return;
  }

  const elHost = getBezelHost();
  elHost.querySelector(`.${FALLBACK_BEZEL_CLASS}`)?.remove();
  const { top, left, width, height } = elPlayer.getBoundingClientRect();
  const iconSize = getPlayButtonIconSize();
  const circleSize = Math.round(iconSize * BEZEL_CIRCLE_TO_ICON_RATIO);
  const iconName: keyof typeof svgs = isRated ? rating : `un${rating}`;
  const elContainer = document.createElement("div");
  elContainer.className = FALLBACK_BEZEL_CLASS;
  const { style } = elContainer;
  style.setProperty("--ytr-bezel-icon-size", `${iconSize}px`);
  style.setProperty("--ytr-bezel-circle-size", `${circleSize}px`);
  style.top = `${top}px`;
  style.left = `${left}px`;
  style.width = `${width}px`;
  style.height = `${height}px`;
  style.zIndex = String(MAX_Z_INDEX);
  const elBezel = document.createElement("div");
  elBezel.className = "ytp-bezel";
  elBezel.setAttribute("role", "status");
  const elBezelIcon = document.createElement("div");
  elBezelIcon.className = "ytp-bezel-icon";
  elBezelIcon.append(createIconElement(svgs[iconName]));
  elBezel.append(elBezelIcon);
  elContainer.append(elBezel);
  elBezel.addEventListener("animationend", () => elContainer.remove(), { once: true });
  elHost.append(elContainer);
}
