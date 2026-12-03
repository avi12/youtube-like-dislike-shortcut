<script lang="ts">
  import { getIsAutoLikePending, sharedState } from "./states.svelte";

  const percentageDisplay = $derived(
    Intl.NumberFormat("en-US", {
      style: "percent",
      minimumFractionDigits: 2
    }).format(sharedState.percentageWatched / 100)
  );

  // YouTube's tooltip targets its parent, and can't find a sibling that an extension added to YouTube's own elements.
  // Inside the host it also gets the page's positioning CSS, and shows through the slot below
  function moveIntoHost(elTooltip: HTMLElement) {
    const root = elTooltip.getRootNode();
    if (!(root instanceof ShadowRoot)) {
      return;
    }

    root.host.append(elTooltip);
    return () => elTooltip.remove();
  }
</script>

{percentageDisplay}
<svelte:element this={"slot"} />

{#if getIsAutoLikePending()}
  <tp-yt-paper-tooltip {@attach moveIntoHost} position="top">
    Auto-liking at {sharedState.autoLikeThreshold}% watch time
  </tp-yt-paper-tooltip>
{/if}

<style>
  :host {
    display: flex !important;
    justify-content: center !important;
    align-items: center !important;
    color: unset !important;
    font-family: var(--yt-ref-typography-values--font-family, Roboto, Arial, sans-serif) !important;
    font-weight: 700 !important;
    font-size: 1.4rem !important;
    font-variant-numeric: tabular-nums !important;
    white-space: nowrap !important;
  }

  ::slotted(tp-yt-paper-tooltip) {
    font-weight: 400;
    line-height: normal;
  }

  :host(ytr-percentage-music[data-append="after"]) {
    margin-left: 6px !important;
  }

  :host(ytr-percentage-music[data-append="before"]) {
    margin-right: 6px !important;
  }

  :host(ytr-percentage) {
    display: block !important;
    align-self: flex-start !important;
    margin-right: 6px !important;
    line-height: 40px !important;
  }
</style>
