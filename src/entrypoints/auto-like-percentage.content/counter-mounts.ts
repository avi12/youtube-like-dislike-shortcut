import { mount, unmount } from "svelte";

import { type ContentScriptContext, createShadowRootUi } from "#imports";
import CsuiAutoLikePercent from "@/lib/auto-like/CsuiAutoLikePercent.svelte";
import { SELECTORS } from "@/lib/shared/utils-initials";

enum CsuiElementName {
  PERCENTAGE = "ytr-percentage",
  PERCENTAGE_FULLSCREEN = "ytr-percentage-fullscreen"
}

interface UiManager {
  name: CsuiElementName;
  selector: string;
  append: "first" | "before" | "after";
  shadowUi: Awaited<ReturnType<typeof createShadowRootUi>> | null;
  isMounting: boolean;
}

const uiManagers: UiManager[] = [
  {
    name: CsuiElementName.PERCENTAGE,
    selector: SELECTORS.PERCENTAGE_CONTAINER,
    append: "first",
    shadowUi: null,
    isMounting: false
  },
  {
    name: CsuiElementName.PERCENTAGE_FULLSCREEN,
    selector: SELECTORS.PERCENTAGE_CONTAINER_FULLSCREEN,
    append: "before",
    shadowUi: null,
    isMounting: false
  }
];

let mountGeneration = 0;

async function mountManager({ ctx, manager }: { ctx: ContentScriptContext; manager: UiManager }) {
  const isAlreadyMounted = Boolean(document.querySelector(manager.name));
  const isSkipped = manager.isMounting || isAlreadyMounted;
  if (isSkipped) {
    return;
  }

  const elAnchor = document.querySelector(manager.selector);
  if (!elAnchor) {
    return;
  }

  manager.isMounting = true;
  const generationWhenStarted = mountGeneration;
  const shadowUi = await createShadowRootUi(ctx, {
    name: manager.name,
    position: "inline",
    append: manager.append,
    anchor: manager.selector,
    onMount(elShadowContainer) {
      return mount(CsuiAutoLikePercent, { target: elShadowContainer });
    },
    onRemove(app) {
      if (app) {
        void unmount(app);
      }
    }
  });
  manager.isMounting = false;

  const isStale = generationWhenStarted !== mountGeneration || !document.querySelector(manager.selector);
  if (isStale) {
    return;
  }

  manager.shadowUi = shadowUi;
  shadowUi.mount();
}

export async function mountUi(ctx: ContentScriptContext) {
  await Promise.all(
    uiManagers.map(manager =>
      mountManager({
        ctx,
        manager
      })
    )
  );
}

export function unmountUi() {
  mountGeneration++;
  for (const manager of uiManagers) {
    manager.shadowUi?.remove();
    manager.shadowUi = null;
  }
}
