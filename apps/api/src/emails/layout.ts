/**
 * Shared email shell for spottie (docs/BRAND.md: Navy · coral, Baloo 2 headings, Plus Jakarta Sans body).
 * Email clients need tables and inline styles, so this is plain string HTML, not the web app's Tailwind.
 * Web fonts load in Apple Mail and iOS; Gmail and Outlook fall back to the system stacks below.
 */

export const C = {
  ink: "#0f1f3d",
  muted: "#5b6580",
  subtle: "#98a0b4",
  line: "#f0e8e4",
  canvas: "#fbf8f6",
  coral: "#ff6f61",
  coralText: "#e04a3c",
  blush: "#ffc7c0",
  soft: "#fff0ee",
  night: "#0d1526",
  nightMuted: "#9aa3b8",
} as const;

export const FONT_DISPLAY = `'Baloo 2','Nunito','Arial Rounded MT Bold','Helvetica Neue',Arial,sans-serif`;
export const FONT_BODY = `'Plus Jakarta Sans','Manrope','Helvetica Neue',Helvetica,Arial,sans-serif`;

export type Email = { subject: string; preheader: string; html: string; text: string };

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Absolute asset URL. Emails can't use relative paths; email images live in apps/webapp/public (brand/ and email/, sized for email). */
export const asset = (appUrl: string, path: string) => `${appUrl.replace(/\/$/, "")}${path}`;

export function button(href: string, label: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-radius:14px;background:${C.coral};">
<a href="${esc(href)}" style="display:inline-block;padding:15px 26px;font-family:${FONT_BODY};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:14px;">${esc(label)}&nbsp;&rarr;</a>
</td></tr></table>`;
}

export function h1(text: string, color: string = C.ink) {
  return `<h1 style="margin:0;font-family:${FONT_DISPLAY};font-size:34px;line-height:1.05;font-weight:800;letter-spacing:-0.4px;color:${color};">${text}</h1>`;
}

export function p(text: string, extra = "") {
  return `<p style="margin:0;font-family:${FONT_BODY};font-size:16px;line-height:1.6;color:${C.muted};${extra}">${text}</p>`;
}

export const spacer = (h: number) => `<div style="height:${h}px;line-height:${h}px;font-size:1px;">&nbsp;</div>`;

export function layout(opts: {
  appUrl: string;
  preheader: string;
  body: string;
  /** Marketing emails must carry an unsubscribe link; transactional ones say why they were sent. */
  footerNote: string;
  unsubscribeUrl?: string;
}) {
  const { appUrl, preheader, body, footerNote, unsubscribeUrl } = opts;
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light">
<title>spottie</title>
<link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@700;800&family=Plus+Jakarta+Sans:wght@400;600;700&family=Nunito:wght@800;900&family=Manrope:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  @media (max-width:620px){ .card{border-radius:0!important} .pad{padding-left:24px!important;padding-right:24px!important} .h1 h1{font-size:28px!important} .stack td{display:block!important;width:100%!important} }
  a{color:${C.coralText}}
</style>
</head>
<body style="margin:0;padding:0;background:${C.canvas};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.canvas};">
<tr><td align="center" style="padding:32px 12px;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
    <tr><td style="padding:0 8px 20px;">
      <a href="${esc(appUrl)}"><img src="${asset(appUrl, "/brand/spottie-lockup.png")}" width="128" height="43" alt="spottie" style="display:block;border:0;"></a>
    </td></tr>
    <tr><td class="card" style="background:#ffffff;border-radius:24px;border:1px solid ${C.line};overflow:hidden;">
      ${body}
    </td></tr>
    <tr><td class="pad" style="padding:24px 8px 0;font-family:${FONT_BODY};font-size:12.5px;line-height:1.6;color:${C.subtle};">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td valign="middle" style="padding-right:10px;"><img src="${asset(appUrl, "/brand/spottie-mark-512.png")}" width="22" height="22" alt="" style="display:block;border:0;"></td>
        <td valign="middle" style="font-family:${FONT_DISPLAY};font-size:15px;font-weight:800;color:${C.ink};">Find yourself in every photo.</td>
      </tr></table>
      ${spacer(8)}
      Questions? Write to <a href="mailto:support@spottie.co" style="color:${C.muted};">support@spottie.co</a>.<br>${footerNote}<br>Selfies are never stored.${unsubscribeUrl ? ` &middot; <a href="${esc(unsubscribeUrl)}" style="color:${C.subtle};">Unsubscribe</a>` : ""}
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`;
}
