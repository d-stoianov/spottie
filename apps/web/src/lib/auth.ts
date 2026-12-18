import { createAuthClient } from "better-auth/react";
import { anonymousClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({ plugins: [anonymousClient()] });

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
