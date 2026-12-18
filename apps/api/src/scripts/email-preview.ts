/**
 * Write every email template to HTML files for previewing in a browser.
 *   pnpm --filter @spottie/api email:preview [outDir] [appUrl]
 * appUrl defaults to the local web dev server, which serves /brand and /landing assets.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchEmail, verifyCodeEmail, welcomeEmail } from "../emails/templates";

const outDir = resolve(process.argv[2] ?? "email-preview");
const appUrl = process.argv[3] ?? "http://localhost:5173";
mkdirSync(outDir, { recursive: true });

const emails = {
  "verify-code": verifyCodeEmail({ appUrl, code: "482913", name: "Anna" }),
  welcome: welcomeEmail({ appUrl, name: "Anna" }),
  launch: launchEmail({ appUrl, unsubscribeUrl: `${appUrl}/unsubscribe?t=preview` }),
};
for (const [name, e] of Object.entries(emails)) {
  writeFileSync(join(outDir, `${name}.html`), e.html);
  writeFileSync(join(outDir, `${name}.txt`), `Subject: ${e.subject}\nPreheader: ${e.preheader}\n\n${e.text}\n`);
  console.log(`${name}: ${e.subject}`);
}
console.log(`Wrote ${Object.keys(emails).length} emails to ${outDir}`);
