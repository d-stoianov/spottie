# spottie emails

Templates live in `apps/api/src/emails/` (`templates.ts`, shared shell in `layout.ts`). Each returns `{ subject, preheader, html, text }`. Screenshots here are desktop previews.

| Template | When | Screenshot |
|---|---|---|
| `verifyCodeEmail` | 6-digit code to confirm the email at sign-up (or sign in) | `verify-code.png` |
| `welcomeEmail` | After the account is created | `welcome.png` |
| `launchEmail` | Marketing: launch / newsletter to photographers and organizers (has an unsubscribe link) | `launch.png` |

Preview: `pnpm --filter @spottie/api email:preview <outDir> [appUrl]` writes HTML and plain-text files. Images load from `appUrl` (`/brand/*.png` logo files and `/landing/*.jpg` photos in `apps/webapp/public`), so run the web dev server or pass the production URL.

Sending: through Resend (`apps/api/src/lib/mail.ts`, set up in `DEPLOY.md`). `verifyCodeEmail` and `welcomeEmail` are wired into Better Auth (`apps/api/src/auth.ts`); `launchEmail` is not sent by anything yet (it needs a mailing list and a working unsubscribe). Copy is English only (the web app has six languages, see `docs/I18N.md`).
