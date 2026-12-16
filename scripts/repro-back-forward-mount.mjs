import { writeFileSync } from "node:fs";

import { launchMutedHeadlessChrome, SIGNED_IN_TEST_PROFILE, sleep } from "./headless-chrome.mjs";

const POLL_INTERVAL_MS = 100;
const MAX_POLLS = 150;
const SETTLE_MS = 8000;
const HOME_SETTLE_MS = 1500;
const BACK_SETTLE_MS = 1000;

const [extensionPath, delaysText = "0,50,100,200,400,800", screenshotPath = ""] = process.argv.slice(2);
const delays = delaysText.split(",").map(Number);
const browser = await launchMutedHeadlessChrome({
  extensionPath,
  profilePath: SIGNED_IN_TEST_PROFILE,
  profileDirectory: "Profile 1"
});

function evaluate(expression) {
  return browser.evaluate(expression);
}

async function waitFor(expression) {
  for (let attempt = 0; attempt < MAX_POLLS; attempt++) {
    if (await evaluate(expression).catch(() => false)) {
      return true;
    }

    await sleep(POLL_INTERVAL_MS);
  }

  return false;
}

const ANCHOR = `document.querySelector("ytd-watch-flexy:not([hidden]) #actions ytd-menu-renderer")`;
const COUNTER_STATE = `(() => {
  const el = document.querySelector("ytd-watch-flexy:not([hidden]) ytr-percentage");
  const rated = [...document.querySelectorAll("ytd-watch-flexy:not([hidden]) like-button-view-model button, ytd-watch-flexy:not([hidden]) dislike-button-view-model button")].some(button => button.ariaPressed === "true");
  return { path: location.pathname + location.search, isLive: Boolean(document.querySelector("#movie_player .ytp-live")), anyCounter: document.querySelectorAll("ytr-percentage").length, paused: document.querySelector("video")?.paused, time: Math.round(document.querySelector("video")?.currentTime ?? -1), isCounterShown: Boolean(el && el.getClientRects().length > 0), rated };
})()`;

const NEVER_REACHED_THRESHOLD = 99;

async function enableAutoLike() {
  await browser.send("Page.navigate", { url: "https://www.youtube.com/robots.txt" }, browser.sessionId);
  let worker;
  for (let attempt = 0; attempt < MAX_POLLS && !worker; attempt++) {
    await sleep(POLL_INTERVAL_MS);
    const { targetInfos } = await browser.send("Target.getTargets");
    worker = targetInfos.find(target => target.type === "service_worker" && target.url.includes(browser.extensionId));
  }

  const { sessionId: workerSessionId } = await browser.send("Target.attachToTarget", {
    targetId: worker.targetId,
    flatten: true
  });
  await browser.evaluate(
    `chrome.storage.sync.set(${JSON.stringify({
      isAutoLike: true,
      autoLikeThreshold: NEVER_REACHED_THRESHOLD
    })})`,
    workerSessionId
  );
}

const results = [];
try {
  await enableAutoLike();
  for (const delay of delays) {
    await browser.send("Page.navigate", { url: "https://www.youtube.com/" }, browser.sessionId);
    await waitFor(
      `Boolean(document.querySelector('ytd-rich-item-renderer a.ytLockupViewModelContentImage[href^="/watch"]:not([href*="list="])'))`
    );
    await sleep(HOME_SETTLE_MS);
    const href = await evaluate(
      `(() => {
  const el = document.querySelector('ytd-rich-item-renderer a.ytLockupViewModelContentImage[href^="/watch"]:not([href*="list="])');
  el.click();
  return el.getAttribute("href");
})()`
    );
    await waitFor(`location.pathname === "/watch" && Boolean(${ANCHOR})`);
    const isControl = delay < 0;
    if (!isControl) {
      await sleep(delay);
      await evaluate("history.back()");
      await waitFor(`location.pathname === "/"`);
      await sleep(BACK_SETTLE_MS);
      await evaluate("history.forward()");
      await waitFor(`location.pathname === "/watch"`);
    }

    await sleep(SETTLE_MS);
    const state = await evaluate(COUNTER_STATE);
    results.push({
      delay,
      href,
      ...state
    });
    console.log(JSON.stringify(results.at(-1)));
  }

  if (screenshotPath) {
    const { data } = await browser.send("Page.captureScreenshot", { format: "png" }, browser.sessionId);
    writeFileSync(screenshotPath, Buffer.from(data, "base64"));
  }
} finally {
  await browser.close();
}
