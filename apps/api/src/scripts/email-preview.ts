/**
 * Write every email template to HTML files for previewing in a browser.
 *   pnpm --filter @spottie/api email:preview [outDir] [appUrl] [landingUrl]
 * appUrl (webapp, serves /brand) and landingUrl (landing site, serves /landing photos) default to the dev servers.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchEmail, verifyCodeEmail, welcomeEmail } from "../emails/templates";

const outDir = resolve(process.argv[2] ?? "email-preview");
const appUrl = process.argv[3] ?? "http://app.spottie.localhost:7101";
const landingUrl = process.argv[4] ?? "http://spottie.localhost:7100";
mkdirSync(outDir, { recursive: true });

const emails = {
  "verify-code": verifyCodeEmail({ appUrl, code: "482913", name: "Anna" }),
  welcome: welcomeEmail({ appUrl, landingUrl, name: "Anna" }),
  launch: launchEmail({ appUrl, landingUrl, unsubscribeUrl: `${appUrl}/unsubscribe?t=preview` }),
};
for (const [name, e] of Object.entries(emails)) {
  writeFileSync(join(outDir, `${name}.html`), e.html);
  writeFileSync(join(outDir, `${name}.txt`), `Subject: ${e.subject}\nPreheader: ${e.preheader}\n\n${e.text}\n`);
  console.log(`${name}: ${e.subject}`);
}
console.log(`Wrote ${Object.keys(emails).length} emails to ${outDir}`);
