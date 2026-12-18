import { createAuthClient } from "better-auth/react";
import { anonymousClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({ plugins: [anonymousClient()] });

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
export const PHOTOS_PICKER_SCOPE = "https://www.googleapis.com/auth/photospicker.mediaitems.readonly";

/** Link Google with `scope`, keeping any Google scope already granted. */
export function connectGoogle(scope: string, granted: { drive: boolean; photos: boolean }, callbackURL = window.location.pathname) {
  const scopes = new Set([scope]);
  if (granted.drive) scopes.add(DRIVE_SCOPE);
  if (granted.photos) scopes.add(PHOTOS_PICKER_SCOPE);
  return authClient.linkSocial({ provider: "google", scopes: [...scopes], callbackURL });
}
