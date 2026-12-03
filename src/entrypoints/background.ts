import { isRateRequest } from "@/lib/rating/ytr-messaging";
import {
  isMusicCommand,
  isMusicFocusMessage,
  type MusicRateMessage,
  PortName,
  rateForMusicCommand
} from "@/lib/shared/ytmusic-command";

export default defineBackground(() => {
  const musicPortFocus = new Map<Browser.runtime.Port, boolean>();

  function findSingleBackgroundedPort() {
    let backgroundedPort: Browser.runtime.Port | null = null;
    for (const [port, isFocused] of musicPortFocus) {
      if (isFocused) {
        continue;
      }

      if (backgroundedPort) {
        return null;
      }

      backgroundedPort = port;
    }
    return backgroundedPort;
  }

  browser.runtime.onConnect.addListener(port => {
    if (port.name !== PortName.MUSIC_SHORTCUT) {
      return;
    }

    musicPortFocus.set(port, false);

    function handleFocusUpdate(message: unknown) {
      if (!isMusicFocusMessage(message)) {
        return;
      }

      musicPortFocus.set(port, message.isFocused);
    }

    port.onMessage.addListener(handleFocusUpdate);
    port.onDisconnect.addListener(() => {
      musicPortFocus.delete(port);
    });
  });

  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    if (!isRateRequest(message)) {
      return;
    }

    if (sender.tab?.id === undefined || sender.frameId === undefined) {
      return;
    }

    return browser.tabs.sendMessage(sender.tab.id, message, { frameId: sender.frameId });
  });

  browser.commands.onCommand.addListener(command => {
    if (!isMusicCommand(command)) {
      return;
    }

    const backgroundedPort = findSingleBackgroundedPort();
    if (!backgroundedPort) {
      return;
    }

    const message: MusicRateMessage = { rate: rateForMusicCommand[command] };
    backgroundedPort.postMessage(message);
  });
});
