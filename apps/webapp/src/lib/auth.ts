import { createAuthClient } from "better-auth/react";
import { anonymousClient, emailOTPClient } from "better-auth/client/plugins";
import { API_URL, appUrl } from "./urls";

export const authClient = createAuthClient({
  ...(API_URL ? { baseURL: API_URL } : {}),
  fetchOptions: { credentials: "include" },
  plugins: [anonymousClient(), emailOTPClient()],
});

// drive.file: only what the user picks in Google's Drive Picker (see lib/drivePicker.ts).
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const PHOTOS_PICKER_SCOPE = "https://www.googleapis.com/auth/photospicker.mediaitems.readonly";

/** Link Google with `scope`, keeping any Google scope already granted. */
export function connectGoogle(scope: string, granted: { drive: boolean; photos: boolean }, callbackURL = window.location.pathname + window.location.search) {
  const scopes = new Set([scope]);
  if (granted.drive) scopes.add(DRIVE_SCOPE);
  if (granted.photos) scopes.add(PHOTOS_PICKER_SCOPE);
  return authClient.linkSocial({ provider: "google", scopes: [...scopes], callbackURL: appUrl(callbackURL) });
}
