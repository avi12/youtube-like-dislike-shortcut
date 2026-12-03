import { type ButtonTriggers } from "@/lib/settings/button-triggers";
import { defaultAdditionalShortcuts, ShortcutType } from "@/lib/shared/utils-initials";

export { defaultAdditionalShortcuts, ShortcutType };

export const defaultShortcuts = {
  like: ["shiftKey", "Equal"],
  dislike: ["shiftKey", "Minus"],
  unrate: ["shiftKey", "Digit0"]
};

export const keys = $state<{
  combos: typeof defaultShortcuts;
  combosSecondary: Record<ShortcutType, boolean>;
  isRecording: boolean;
  currentlyRecording: ShortcutType | null;
}>({
  combos: defaultShortcuts,
  combosSecondary: {
    [ShortcutType.LIKE]: false,
    [ShortcutType.DISLIKE]: false,
    [ShortcutType.UNRATE]: false
  },
  isRecording: false,
  currentlyRecording: null
});

export function initializeKeys({ like, dislike, unrate }: ButtonTriggers) {
  keys.combos = {
    like: [...like.modifiers, ...like.primary],
    dislike: [...dislike.modifiers, ...dislike.primary],
    unrate: [...unrate.modifiers, ...unrate.primary]
  };
  keys.combosSecondary = {
    [ShortcutType.LIKE]: like.secondary,
    [ShortcutType.DISLIKE]: dislike.secondary,
    [ShortcutType.UNRATE]: unrate.secondary
  };
}
