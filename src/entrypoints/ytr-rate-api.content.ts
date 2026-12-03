import {
  isRateRequest,
  type RateAction,
  rateContextResultSchema,
  YtrMessage,
  ytrMessenger
} from "@/lib/rating/ytr-messaging";
import { executeRateRequest, fetchRateParamsFromNext, toWebRateContext } from "@/lib/rating/ytr-rate-fetch";
import { buildSapisidAuthorization } from "@/lib/rating/ytr-sapisid";
import { YoutubePathname } from "@/lib/shared/utils-initials";

// The answer comes from the page's MAIN world, which any page script can forge
async function requestRateContext(action: RateAction) {
  const response = await ytrMessenger.sendMessage(YtrMessage.GET_RATE_CONTEXT, action).catch(() => null);
  return rateContextResultSchema.safeParse(response).data;
}

async function rateVideoOnPage(action: RateAction) {
  const result = await requestRateContext(action);
  if (!result?.params) {
    return {
      success: false,
      error: "No video context"
    };
  }

  const { context, params } = result;
  const Authorization = await buildSapisidAuthorization();
  if (!Authorization) {
    return {
      success: false,
      error: "No SAPISID cookie"
    };
  }

  try {
    const isOk = await executeRateRequest({
      action,
      context,
      Authorization,
      params
    });
    if (!isOk) {
      return {
        success: false,
        error: "Rate request failed"
      };
    }

    return {
      success: true,
      videoId: context.videoId
    };
  } catch {
    return {
      success: false,
      error: "Rate request threw"
    };
  }
}

async function rateInEmbed(action: RateAction) {
  const result = await requestRateContext(action);
  if (!result) {
    return {
      success: false,
      error: "No embed context"
    };
  }

  const context = toWebRateContext(result.context);
  const Authorization = await buildSapisidAuthorization();
  if (!Authorization) {
    return {
      success: false,
      error: "No SAPISID cookie"
    };
  }

  try {
    const params = await fetchRateParamsFromNext({
      action,
      context,
      Authorization
    });
    if (!params) {
      return {
        success: false,
        error: "No rate params from /next"
      };
    }

    const isOk = await executeRateRequest({
      action,
      context,
      Authorization,
      params
    });
    if (!isOk) {
      return {
        success: false,
        error: "Rate request failed"
      };
    }

    return {
      success: true,
      videoId: context.videoId
    };
  } catch {
    return {
      success: false,
      error: "Rate request threw"
    };
  }
}

function init() {
  browser.runtime.onMessage.addListener((message: unknown) => {
    if (!isRateRequest(message)) {
      return;
    }

    const { action } = message;
    return location.pathname.startsWith(YoutubePathname.EMBED) ? rateInEmbed(action) : rateVideoOnPage(action);
  });
}

export default defineContentScript({
  matches: ["https://www.youtube.com/*", "https://www.youtube-nocookie.com/*"],
  allFrames: true,
  main: () => init()
});
