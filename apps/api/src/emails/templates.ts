import { PLAN_LIMITS } from "@spottie/shared";
import { C, FONT_BODY, FONT_DISPLAY, asset, button, esc, h1, layout, p, spacer, type Email } from "./layout";

/** One-time code for confirming an email address (sign-up) or signing in. */
export function verifyCodeEmail(o: { appUrl: string; code: string; name?: string; minutes?: number }): Email {
  const minutes = o.minutes ?? 10;
  // Keep the code one unbroken string everywhere (subject, preheader, body text node, plain text),
  // next to the words "verification code": that's what Gmail's "Copy code" chip and Apple's
  // one-time-code autofill look for. The spacing is visual only (letter-spacing).
  const code = o.code.replace(/\s/g, "");
  const preheader = `Your spottie verification code is ${code}. It expires in ${minutes} minutes.`;
  const body = `
<div class="pad" style="padding:40px 44px 8px;">
  <div class="h1">${h1(`Here's your code${o.name ? `, ${esc(o.name)}` : ""}`)}</div>
  ${spacer(12)}
  ${p("Enter it in spottie to confirm your email. Then you can create albums, bring in the photos and share one link with your guests.")}
</div>
<div style="padding:24px 0 8px;" align="center">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:14px 22px 14px 32px;background:${C.soft};border:1px solid ${C.blush};border-radius:16px;">
    <div style="font-family:${FONT_BODY};font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${C.muted};padding-bottom:4px;">Verification code</div>
    <div style="font-family:${FONT_DISPLAY};font-size:40px;line-height:48px;font-weight:800;letter-spacing:10px;color:${C.ink};">${esc(code)}</div>
  </td></tr></table>
</div>
<div class="pad" style="padding:16px 44px 40px;" align="center">
  ${p(`The code expires in <strong style="color:${C.ink};">${minutes} minutes</strong>.`, "text-align:center;font-size:14px;")}
</div>
<div class="pad" style="padding:20px 44px;background:${C.canvas};border-top:1px solid ${C.line};">
  ${p("Didn't try to sign up? Ignore this email. Nobody can get into an account without this code.", "font-size:13.5px;")}
</div>`;
  return {
    subject: `${code} is your spottie verification code`,
    preheader,
    html: layout({ appUrl: o.appUrl, preheader, body, footerNote: "You got this email because someone entered this address on spottie." }),
    text: `Your spottie verification code: ${code}\n\nEnter it in spottie to confirm your email. It expires in ${minutes} minutes.\n\nDidn't try to sign up? Ignore this email.`,
  };
}

/** Sent once the account is created and the email is confirmed. */
const free = PLAN_LIMITS.FREE;
/** Free's limits in words, from plans.ts so the email never drifts from the plan ("3 albums, 100 photos each, 500 MB of storage and every import"). */
const FREE_PLAN = `${free.albums} albums, ${free.photosPerAlbum} photos each, ${free.storageGb < 1 ? `${free.storageGb * 1000} MB` : `${free.storageGb} GB`} of storage and every import`;

export function welcomeEmail(o: { appUrl: string; landingUrl?: string; name?: string }): Email {
  const url = (path: string) => asset(o.appUrl, path);
  const photo = (path: string) => asset(o.landingUrl ?? o.appUrl, path);
  const hi = o.name ? `Welcome, ${esc(o.name)}!` : "Welcome to spottie!";
  const step = (n: number, title: string, body: string) => `
<tr><td valign="top" style="padding:0 16px 18px 0;width:40px;">
  <div style="width:36px;height:36px;line-height:36px;text-align:center;border-radius:12px;background:${C.soft};font-family:${FONT_DISPLAY};font-size:18px;font-weight:800;color:${C.coralText};">${n}</div>
</td><td valign="top" style="padding:0 0 18px;">
  <div style="font-family:${FONT_DISPLAY};font-size:19px;font-weight:800;color:${C.ink};line-height:1.2;">${title}</div>
  <div style="font-family:${FONT_BODY};font-size:14.5px;line-height:1.55;color:${C.muted};padding-top:3px;">${body}</div>
</td></tr>`;
  const preheader = "Your account is ready. Create an album, share one link, and every guest finds their photos.";
  const body = `
<div style="position:relative;">
  <img src="${photo("/landing/hero-dance-floor.jpg")}" width="600" alt="Guests on a dance floor" style="display:block;width:100%;height:auto;max-height:260px;object-fit:cover;border:0;">
</div>
<div class="pad" style="padding:36px 44px 8px;">
  <div style="font-family:${FONT_BODY};font-size:13px;font-weight:700;color:${C.coralText};text-transform:uppercase;letter-spacing:0.6px;">You're in</div>
  ${spacer(8)}
  <div class="h1">${h1(`${hi}<br><span style="color:${C.coral};">Let's find some faces.</span>`)}</div>
  ${spacer(14)}
  ${p("Nobody should scroll through 1,847 photos to find the three they're in. Here's how to give every guest their own photos:")}
</div>
<div class="pad" style="padding:22px 44px 6px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    ${step(1, "Create an album", "Name it after the event: the wedding, the party, the conference.")}
    ${step(2, "Bring the photos", "Drag in the whole event, upload a zip, or import from Google Drive.")}
    ${step(3, "Share one link", "Show the QR code or drop the link in the group chat. Guests take a selfie and get every photo they're in.")}
  </table>
</div>
<div class="pad" style="padding:6px 44px 36px;">
  ${button(url("/albums"), "Create your first album")}
</div>
<div class="pad" style="padding:22px 44px;background:${C.soft};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="font-family:${FONT_BODY};font-size:14px;line-height:1.55;color:${C.ink};">
      <strong>Your Free plan:</strong> ${FREE_PLAN}.<br>
      <span style="color:${C.muted};">Guests never need an app or an account, and their selfies are never stored.</span>
    </td>
  </tr></table>
</div>`;
  return {
    subject: o.name ? `Welcome to spottie, ${o.name}` : "Welcome to spottie",
    preheader,
    html: layout({ appUrl: o.appUrl, preheader, body, footerNote: "You got this email because you created a spottie account." }),
    text: `${o.name ? `Welcome, ${o.name}!` : "Welcome to spottie!"} Let's find some faces.\n\n1. Create an album for the event.\n2. Bring the photos: drag them in, upload a zip, or import from Google Drive.\n3. Share one link or QR code. Guests take a selfie and get every photo they're in.\n\nCreate your first album: ${url("/albums")}\n\nYour Free plan: ${FREE_PLAN}.`,
  };
}

/** Marketing / launch email for photographers and organizers. Needs an unsubscribe link. */
export function launchEmail(o: { appUrl: string; landingUrl?: string; unsubscribeUrl: string }): Email {
  const url = (path: string) => asset(o.appUrl, path);
  const site = (path: string) => asset(o.landingUrl ?? o.appUrl, path);
  const tile = (img: string, title: string, body: string) => `
<td valign="top" width="50%" style="padding:6px;">
  <img src="${site(img)}" width="250" alt="" style="display:block;width:100%;height:150px;object-fit:cover;border-radius:16px;border:0;">
  <div style="font-family:${FONT_DISPLAY};font-size:18px;font-weight:800;color:${C.ink};padding:10px 2px 2px;">${title}</div>
  <div style="font-family:${FONT_BODY};font-size:13.5px;line-height:1.5;color:${C.muted};padding:0 2px;">${body}</div>
</td>`;
  const preheader = "2,000 photos. One selfie. All of you. Give every guest their own photos in under a second.";
  const body = `
<div style="background:${C.night};">
  <img src="${url("/brand/email-hero.jpg")}" width="600" height="300" alt="spottie finds one guest in a party crowd: Found you in 14 photos" style="display:block;width:100%;height:auto;border:0;">
  <div class="pad" style="padding:30px 44px 36px;">
    <div class="h1">${h1(`Stop scrolling.<br><span style="color:${C.coral};">Start spotting.</span>`, "#ffffff")}</div>
    ${spacer(14)}
    <p style="margin:0;font-family:${FONT_BODY};font-size:16px;line-height:1.6;color:#d7dbe6;">2,000 photos. One selfie. All of you. spottie finds every photo a guest is in, from the party, the wedding or the conference, in under a second.</p>
    ${spacer(24)}
    ${button(url("/demo"), "Try it free, no signup")}
  </div>
</div>
<div class="pad" style="padding:36px 44px 10px;">
  <div style="font-family:${FONT_BODY};font-size:13px;font-weight:700;color:${C.coralText};text-transform:uppercase;letter-spacing:0.6px;">The endless scroll is over</div>
  ${spacer(8)}
  <h2 style="margin:0;font-family:${FONT_DISPLAY};font-size:26px;line-height:1.1;font-weight:800;color:${C.ink};">Nobody wants to scroll through 1,847 photos to find the three they're in.</h2>
  ${spacer(12)}
  ${p("After every event someone shares a huge folder, and every guest squints through all of it. Most give up by page three. With spottie they take a selfie and skip straight to their photos.")}
</div>
<div class="pad" style="padding:22px 38px 10px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr class="stack">${tile("/landing/wedding-dance.jpg", "Weddings", "Every guest gets their dance-floor moments, not 900 photos of strangers.")}${tile("/landing/toast-champagne.jpg", "Parties", "From the first toast to the last song, everyone finds themselves.")}</tr>
    <tr class="stack">${tile("/landing/birthday-cake.jpg", "Birthdays", "Candles, cake, chaos. Send each friend exactly their photos.")}${tile("/landing/concert.jpg", "Festivals &amp; conferences", "One QR code, thousands of happy attendees.")}</tr>
  </table>
</div>
<div class="pad" style="padding:26px 44px 40px;">
  <div style="background:${C.soft};border-radius:20px;padding:26px 26px 28px;">
    <h2 style="margin:0;font-family:${FONT_DISPLAY};font-size:24px;line-height:1.1;font-weight:800;color:${C.ink};">Your face is the search bar.</h2>
    ${spacer(10)}
    ${p("Bring the photos, share one link, guests take a selfie. No app and no account for guests, and selfies are never stored.", "font-size:15px;")}
    ${spacer(20)}
    ${button(url("/sign-up"), "Create your first album free")}
  </div>
</div>`;
  return {
    subject: "Stop scrolling. Start spotting.",
    preheader,
    html: layout({ appUrl: o.appUrl, preheader, body, footerNote: "You're getting this because you signed up for spottie news.", unsubscribeUrl: o.unsubscribeUrl }),
    text: `Stop scrolling. Start spotting.\n\n2,000 photos. One selfie. All of you. spottie finds every photo a guest is in, in under a second.\n\nTry it free, no signup: ${url("/demo")}\n\nUnsubscribe: ${o.unsubscribeUrl}`,
  };
}
