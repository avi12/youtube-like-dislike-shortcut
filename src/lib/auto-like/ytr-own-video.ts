import { YtrMessage, ytrMessenger } from "@/lib/rating/ytr-messaging";
import { z } from "@/lib/shared/zod";

// `undefined` means the player doesn't know the current video yet
export async function getIsOwnVideo() {
  const response: unknown = await ytrMessenger.sendMessage(YtrMessage.GET_IS_OWN_VIDEO, undefined).catch(() => null);
  return z.boolean().safeParse(response).data;
}
