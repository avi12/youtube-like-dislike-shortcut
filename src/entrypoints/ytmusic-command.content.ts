import { rateVideo } from "@/lib/rating/ytr-buttons";
import { isMusicRateMessage, type MusicFocusMessage, PortName } from "@/lib/shared/ytmusic-command";

let activePort: Browser.runtime.Port | null = null;

function handleRateMessage(message: unknown) {
  if (!isMusicRateMessage(message)) {
    return;
  }

  void rateVideo(message.rate);
}

function sendFocusState() {
  if (!activePort) {
    return;
  }

  const message: MusicFocusMessage = { isFocused: document.hasFocus() };
  activePort.postMessage(message);
}

function handleDisconnect() {
  activePort = null;
  connect();
}

function connect() {
  activePort = browser.runtime.connect({ name: PortName.MUSIC_SHORTCUT });
  activePort.onMessage.addListener(handleRateMessage);
  activePort.onDisconnect.addListener(handleDisconnect);
  sendFocusState();
}

export default defineContentScript({
  matches: ["https://music.youtube.com/*"],
  main() {
    connect();
    addEventListener("focus", sendFocusState);
    addEventListener("blur", sendFocusState);
    document.addEventListener("visibilitychange", sendFocusState);
  }
});
