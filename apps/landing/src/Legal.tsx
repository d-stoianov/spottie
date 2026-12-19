import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { PLAN_PRICING } from "@spottie/shared";
import { Logo } from "@spottie/ui";
import { langPath } from "./urls";

/**
 * spottie.co/privacy and spottie.co/terms (English; linked from the Google OAuth consent screen,
 * the landing footer and the app's sign-up form). Keep them in step with what the product does:
 * data stored, processors, regions. Prerendered by scripts/prerender.mjs.
 */
export type LegalDoc = "privacy" | "terms";

export const LEGAL_UPDATED = "19 December 2026";
const CONTACT = "support@spottie.co";
const eur = (n: number) => `€${n.toFixed(2)}`;

interface Section {
  h: string;
  body: ReactNode;
}

const Mail = () => (
  <a href={`mailto:${CONTACT}`} className="font-semibold text-coral underline-offset-4 hover:underline">
    {CONTACT}
  </a>
);

export const LEGAL: Record<LegalDoc, { title: string; description: string; intro: ReactNode; sections: Section[] }> = {
  privacy: {
    title: "Privacy Policy",
    description: "How spottie collects, uses and protects personal data, including photos, face data and selfies.",
    intro: (
      <>
        spottie (“spottie”, “we”, “us”) lets event organizers share their photos and lets each guest find the photos they are in with one selfie. This
        policy explains what personal data we process on spottie.co, app.spottie.co and api.spottie.co, why, and the choices you have. Questions:{" "}
        <Mail />.
      </>
    ),
    sections: [
      {
        h: "1. Our role",
        body: (
          <>
            <p>
              For <strong>accounts</strong>, billing, emails and analytics, spottie is the data controller. For the <strong>event photos</strong> an
              organizer uploads, and the face data we compute from them, the organizer decides what is uploaded and who receives the guest link; we
              process those photos on the organizer’s behalf to provide the service. Organizers must have a lawful basis to share the photos and must
              tell their guests about spottie (see our Terms).
            </p>
          </>
        ),
      },
      {
        h: "2. What we collect",
        body: (
          <ul>
            <li>
              <strong>Account data:</strong> name, email address, a hashed password (never the password itself) or, if you sign in with Google,
              your Google account’s name, email address, profile picture and account ID. If you upload a profile photo or choose to use your Google
              picture, we store it to show on your account (you can remove it in Settings at any time). Demo users get a temporary account with no email.
            </li>
            <li>
              <strong>Photos and albums:</strong> the photos organizers upload or import, file names, sizes, image dimensions, the capture time stored
              in the photo (EXIF), album names, descriptions, event dates, covers, and settings.
            </li>
            <li>
              <strong>Face data (biometric):</strong> for every face detected in an uploaded photo we store its position and a numeric face
              signature (a 512-number vector). Signatures cannot be turned back into a picture, but they are biometric data under the GDPR.
            </li>
            <li>
              <strong>Guest selfies:</strong> a selfie is processed in memory to compute one face signature, compared with the album, and discarded
              immediately. <strong>We never store selfies.</strong> We keep the search result (which photos matched and a similarity score) so the
              guest can return to their photos; it is not linked to the guest’s name or email.
            </li>
            <li>
              <strong>Payments:</strong> handled by Polar (polar.sh), our reseller and merchant of record. We receive and store your plan,
              subscription status and renewal date; card and billing details go directly to Polar and never reach us.
            </li>
            <li>
              <strong>Emails:</strong> confirmation codes and service emails are sent from noreply@spottie.co through Resend, which processes your
              address and the message.
            </li>
            <li>
              <strong>Usage and device data:</strong> on our websites we use PostHog (EU) for product analytics and session recordings: pages
              viewed, clicks, browser and device type, approximate location from the IP address, and screen recordings with every typed input
              masked. Our servers also keep short technical logs (IP address, request, time) for security and debugging.
            </li>
          </ul>
        ),
      },
      {
        h: "3. Why we use it (legal bases)",
        body: (
          <ul>
            <li>
              <strong>To provide spottie</strong> (accounts, albums, uploads, imports, face matching, downloads, billing): performance of our contract
              with you (GDPR art. 6(1)(b)).
            </li>
            <li>
              <strong>Face matching:</strong> a guest who takes a selfie asks us to search the album; we process the selfie’s face data on the basis
              of that explicit consent (art. 9(2)(a)), which is given each time and can be withheld by simply not taking one. Organizers are
              responsible for the lawful basis for the faces in the photos they upload.
            </li>
            <li>
              <strong>Security, fraud prevention, abuse and nudity filtering</strong>, and <strong>improving the product</strong> with analytics:
              our legitimate interests (art. 6(1)(f)). You can object at any time (see section 8).
            </li>
            <li>
              <strong>Legal obligations</strong> such as tax records for payments (art. 6(1)(c)).
            </li>
          </ul>
        ),
      },
      {
        h: "4. Google user data",
        body: (
          <>
            <p>
              If you choose “Sign in with Google”, we receive your name, email address, profile picture and Google account ID to create and secure
              your account. If you connect <strong>Google Drive</strong> (read-only) or the <strong>Google Photos picker</strong>, we access only the
              folders or the photos you select, solely to import them into your album. We store the access tokens so an import can finish in the
              background; you can disconnect in spottie’s Settings or at myaccount.google.com/permissions at any time.
            </p>
            <p>
              We do not use Google user data for advertising, do not sell it, do not use it to train general AI models, and do not let humans read
              it except with your permission, for security, or where the law requires. spottie’s use and transfer of information received from
              Google APIs adheres to the{" "}
              <a className="font-semibold text-coral underline-offset-4 hover:underline" href="https://developers.google.com/terms/api-services-user-data-policy">
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements.
            </p>
          </>
        ),
      },
      {
        h: "5. Who we share data with",
        body: (
          <>
            <p>We do not sell personal data. We use these service providers (processors), bound by data processing agreements:</p>
            <ul>
              <li>
                <strong>Railway</strong>: hosting of our servers and database (United States) and photo storage (Amsterdam, EU).
              </li>
              <li>
                <strong>Resend</strong>: sending emails (EU region).
              </li>
              <li>
                <strong>Polar</strong>: payments, subscription billing, invoices and sales tax, as merchant of record.
              </li>
              <li>
                <strong>PostHog</strong>: product analytics and session recordings (EU cloud).
              </li>
              <li>
                <strong>Google</strong>: sign-in and imports, only when you choose them.
              </li>
            </ul>
            <p>
              Guests only ever see the photos they match; organizers see their own albums and photos. We may disclose data if the law requires it or
              to protect people’s safety and our rights.
            </p>
          </>
        ),
      },
      {
        h: "6. International transfers",
        body: (
          <p>
            Our application servers and database are in the United States. Transfers from the EU/EEA rely on the European Commission’s Standard
            Contractual Clauses and, where the provider is certified, the EU–US Data Privacy Framework.
          </p>
        ),
      },
      {
        h: "7. How long we keep it",
        body: (
          <ul>
            <li>Photos, their face data and match results stay until the organizer deletes the photo or album, or the account is deleted.</li>
            <li>Deleting a photo deletes its face signatures. Deleting an album deletes all of its photos, face data and stored files.</li>
            <li>Selfies are never stored.</li>
            <li>Account data stays while the account exists. Payment records are kept as long as tax law requires.</li>
            <li>Analytics data is kept by PostHog for up to 12 months; server logs for a few weeks.</li>
          </ul>
        ),
      },
      {
        h: "8. Your rights",
        body: (
          <>
            <p>
              Under the GDPR you can ask for access to your data, correction, deletion, restriction, a portable copy, and you can object to processing
              based on legitimate interests or withdraw consent at any time. Email <Mail /> and we will answer within one month.
            </p>
            <p>
              <strong>If you appear in someone’s event photos</strong>, you can ask the organizer to remove them, or contact us and we will delete
              the face data for your face. You also have the right to complain to a data protection authority, in the Netherlands the{" "}
              <a className="font-semibold text-coral underline-offset-4 hover:underline" href="https://autoriteitpersoonsgegevens.nl">
                Autoriteit Persoonsgegevens
              </a>
              .
            </p>
          </>
        ),
      },
      {
        h: "9. Cookies and local storage",
        body: (
          <ul>
            <li>
              <strong>Session cookie</strong> (strictly necessary): keeps you signed in across spottie.co subdomains.
            </li>
            <li>
              <strong>Preferences</strong>: your language and library view settings, stored in your browser.
            </li>
            <li>
              <strong>Analytics</strong>: PostHog cookies and local storage that recognise a returning browser across spottie.co and app.spottie.co.
            </li>
          </ul>
        ),
      },
      {
        h: "10. Security",
        body: (
          <p>
            Photos are kept in a private bucket and served only through short-lived signed links; traffic is encrypted with HTTPS; passwords are
            hashed; access to production systems is restricted. No system is perfectly secure, but we will inform you and the authorities of a
            breach as the law requires.
          </p>
        ),
      },
      {
        h: "11. Children",
        body: (
          <p>
            spottie accounts are for people aged 16 or older. Organizers who upload photos showing children are responsible for having the consent
            of their parents or guardians.
          </p>
        ),
      },
      {
        h: "12. Changes",
        body: <p>We will post any update here with a new date, and tell account holders by email about important changes.</p>,
      },
    ],
  },
  terms: {
    title: "Terms of Service",
    description: "The terms for using spottie: accounts, plans and payments, your photos, guests and acceptable use.",
    intro: (
      <>
        These terms are the agreement between you and spottie (“spottie”, “we”, “us”) for using spottie.co, app.spottie.co and the guest pages
        (together, “spottie”). By creating an account, uploading photos or using a guest link you agree to them and to our{" "}
        <a href="/privacy" className="font-semibold text-coral underline-offset-4 hover:underline">
          Privacy Policy
        </a>
        . Questions: <Mail />.
      </>
    ),
    sections: [
      {
        h: "1. The service",
        body: (
          <p>
            spottie lets organizers (photographers, hosts, companies) upload or import event photos into albums and share a link or QR code. Each
            guest takes a selfie and gets the photos they appear in. Matching is automatic and may miss photos or include a wrong one; it is not a
            means of identifying people.
          </p>
        ),
      },
      {
        h: "2. Accounts",
        body: (
          <p>
            You must be at least 16, give accurate details and keep your login safe. You are responsible for what happens in your account. Demo
            accounts are temporary and limited; sign up to keep your album. You can stop using spottie and ask us to delete your account at any
            time.
          </p>
        ),
      },
      {
        h: "3. Plans and payments",
        body: (
          <ul>
            <li>
              <strong>Free</strong>: limited albums and photos per album, as shown on the pricing page.
            </li>
            <li>
              <strong>Pro</strong>: {eur(PLAN_PRICING.PRO.eurPerMonth)} per month with {PLAN_PRICING.PRO.storageGb} GB of photo storage. Extra
              storage costs {eur(PLAN_PRICING.EXTRA_STORAGE.eurPerMonth)} per month per {PLAN_PRICING.EXTRA_STORAGE.storageGb} GB.
            </li>
            <li>
              Prices are in euros; VAT is added where it applies. Orders are processed by our reseller Polar (polar.sh), the merchant of record,
              which issues your invoices and handles payment and sales tax. Subscriptions are billed monthly in advance and renew automatically
              until you cancel. You can cancel any time in Settings; Pro then stays active until the end of the paid month. Payments already made are
              not refunded except where the law requires.
            </li>
            <li>
              We may change prices with at least 30 days’ notice by email; the new price applies from your next billing period, and you can cancel
              before then.
            </li>
            <li>If a payment fails and is not fixed, the account returns to the Free plan; albums over the Free limits become read-only.</li>
          </ul>
        ),
      },
      {
        h: "4. Your photos",
        body: (
          <>
            <p>
              You keep all rights to the photos and content you upload. You give spottie a worldwide, non-exclusive, royalty-free licence to store,
              copy, resize, analyse (including detecting faces and computing face signatures) and display them, only to run spottie for you and your
              guests. The licence ends when you delete the content, apart from backups that expire on their normal schedule.
            </p>
          </>
        ),
      },
      {
        h: "5. Organizers’ responsibilities",
        body: (
          <ul>
            <li>You have the rights to upload and share the photos, and a lawful basis under data protection law to have the faces in them analysed.</li>
            <li>
              You tell your guests that photos are shared through spottie and that face matching is used, for example on the invitation, at the venue
              or with the QR code, and you remove photos when someone asks.
            </li>
            <li>For photos showing children, you have the consent of their parents or guardians.</li>
            <li>You share the guest link only with the people it is meant for, and turn it off when it should stop working.</li>
          </ul>
        ),
      },
      {
        h: "6. Guests",
        body: (
          <p>
            Taking a selfie on a guest page means you ask spottie to compare your face with the album’s photos. The selfie is not stored. Only
            take a selfie of yourself, and use the photos you receive in line with the organizer’s wishes and other people’s privacy.
          </p>
        ),
      },
      {
        h: "7. Acceptable use",
        body: (
          <>
            <p>You must not use spottie to:</p>
            <ul>
              <li>upload illegal content, sexual content involving minors, or intimate images without consent;</li>
              <li>identify, track or profile people, or search for people in photos without their knowledge (for example with someone else’s selfie);</li>
              <li>infringe others’ copyright, privacy or other rights;</li>
              <li>attack, overload, scrape or reverse-engineer the service, or get around its limits.</li>
            </ul>
            <p>
              We automatically hide photos with explicit nudity, and we may remove content or suspend accounts that break these terms, with notice
              where reasonable.
            </p>
          </>
        ),
      },
      {
        h: "8. Availability and changes",
        body: (
          <p>
            We work to keep spottie available and your photos safe, but the service is provided “as is” and may change, be interrupted or have
            errors. Keep your own copies of your original photos. We may change features; we will tell you in advance about changes that
            materially reduce what a paid plan includes.
          </p>
        ),
      },
      {
        h: "9. Ending",
        body: (
          <p>
            You can delete your albums and account whenever you like. We may end or suspend your access for serious or repeated breaches of these
            terms, or if the law requires it. If we discontinue spottie, we will give at least 30 days’ notice so you can download your photos, and
            refund any prepaid period not used.
          </p>
        ),
      },
      {
        h: "10. Liability",
        body: (
          <p>
            Nothing in these terms limits liability that cannot be limited by law, including for intent or gross negligence, or your mandatory
            rights as a consumer. Otherwise, spottie is not liable for indirect or consequential loss, and our total liability is limited to the
            amount you paid us in the 12 months before the claim (or €100 if you use the Free plan).
          </p>
        ),
      },
      {
        h: "11. Changes to these terms",
        body: (
          <p>
            We may update these terms. We will post the new version here and tell account holders about important changes by email at least 30
            days before they apply. If you do not agree, you can cancel before then.
          </p>
        ),
      },
      {
        h: "12. Law and disputes",
        body: (
          <p>
            These terms are governed by Dutch law. Disputes go to the competent court in Amsterdam, the Netherlands. If you are a consumer, you
            keep the protection of the mandatory laws of your country of residence and may also bring a claim there.
          </p>
        ),
      },
    ],
  },
};

/** A legal page in the landing site's style: header with the logo, a readable article, footer links. */
export function LegalPage({ doc }: { doc: LegalDoc }) {
  const { t, i18n } = useTranslation();
  const d = LEGAL[doc];
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="flex items-center justify-between px-6 py-4 sm:px-10">
        <a href={langPath(i18n.resolvedLanguage ?? "en")} className="focus-ring rounded-lg" aria-label="spottie">
          <Logo />
        </a>
        <nav className="flex gap-1 text-sm">
          <a href="/privacy" className={`btn btn-sm ${doc === "privacy" ? "btn-secondary" : "btn-ghost"}`}>
            {t("common.privacy")}
          </a>
          <a href="/terms" className={`btn btn-sm ${doc === "terms" ? "btn-secondary" : "btn-ghost"}`}>
            {t("common.terms")}
          </a>
        </nav>
      </header>
      <main className="mx-auto max-w-3xl px-6 pb-20 pt-6 sm:px-10">
        <p className="text-sm font-semibold text-coral">Last updated {LEGAL_UPDATED}</p>
        <h1 className="mt-2 text-5xl leading-[1.02] text-ink">{d.title}</h1>
        <p className="mt-5 text-lg leading-relaxed text-muted">{d.intro}</p>
        <div className="legal mt-10 space-y-9 rounded-[28px] border border-line bg-white p-6 sm:p-10">
          {d.sections.map((s) => (
            <section key={s.h}>
              <h2 className="text-2xl leading-tight text-ink">{s.h}</h2>
              <div className="mt-3 space-y-3 text-[15.5px] leading-relaxed text-ink/80">{s.body}</div>
            </section>
          ))}
        </div>
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-line px-6 py-6 text-sm text-muted sm:px-10">
        <Logo className="scale-90" />
        <span>
          <a href={`mailto:${CONTACT}`} className="hover:text-ink">
            {CONTACT}
          </a>
        </span>
      </footer>
    </div>
  );
}
