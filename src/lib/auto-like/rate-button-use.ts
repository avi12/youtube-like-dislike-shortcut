import { isHtmlElement } from "@/lib/shared/dom-guards";

export function onRateButtonUse({ selector, callback }: { selector: string; callback: () => void }) {
  function handleEvent(event: Event) {
    const { target: elTarget } = event;
    const isInsideRateButtons = isHtmlElement(elTarget) && Boolean(elTarget.closest(selector));
    if (isInsideRateButtons) {
      callback();
    }
  }

  document.addEventListener("pointerdown", handleEvent, { capture: true });
  document.addEventListener("keydown", handleEvent, { capture: true });
  document.addEventListener("click", handleEvent);
}
