// Prerender spottie.co: one static page per language (/, /nl/, /de/, /es/, /uk/, /ru/) with its own
// title, description, canonical, hreflang alternates, Open Graph/Twitter tags and JSON-LD, plus
// sitemap.xml and robots.txt. Runs after `vite build` and `vite build --ssr` (see package.json).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SITE = "https://spottie.co";
const APP = (process.env.VITE_APP_URL ?? "https://app.spottie.co").replace(/\/$/, "");
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const { render, renderLegal, legalDocs, languages, pricing } = await import(new URL("../dist-ssr/entry-server.js", import.meta.url).href);

const OG_LOCALE = { en: "en_US", nl: "nl_NL", de: "de_DE", es: "es_ES", uk: "uk_UA", ru: "ru_RU" };
const path = (lng) => (lng === "en" ? "/" : `/${lng}/`);
const url = (lng) => `${SITE}${path(lng)}`;
const attr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const json = (o) => JSON.stringify(o).replace(/</g, "\\u003c");

const template = readFileSync(`${dist}index.html`, "utf8");
if (!template.includes("<!--app-->") || !template.includes("<!--head-->")) throw new Error("index.html lacks <!--app--> / <!--head--> markers");

const alternates = [
  ...languages.map((l) => `<link rel="alternate" hreflang="${l}" href="${url(l)}" />`),
  `<link rel="alternate" hreflang="x-default" href="${url("en")}" />`,
].join("\n    ");

for (const lng of languages) {
  const page = await render(lng);
  const structured = [
    { "@context": "https://schema.org", "@type": "Organization", name: "spottie", url: SITE, logo: `${SITE}/apple-touch-icon.png` },
    { "@context": "https://schema.org", "@type": "WebSite", name: "spottie", url: url(lng), inLanguage: lng },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "spottie",
      url: APP,
      applicationCategory: "PhotographyApplication",
      operatingSystem: "Web",
      description: page.description,
      inLanguage: lng,
      offers: [
        { "@type": "Offer", name: page.free, price: pricing.FREE.eurPerMonth.toFixed(2), priceCurrency: "EUR" },
        { "@type": "Offer", name: page.pro, price: pricing.PRO.eurPerMonth.toFixed(2), priceCurrency: "EUR" },
      ],
    },
  ];
  const head = `<link rel="canonical" href="${url(lng)}" />
    ${alternates}
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="spottie" />
    <meta property="og:url" content="${url(lng)}" />
    <meta property="og:title" content="${attr(page.title)}" />
    <meta property="og:description" content="${attr(page.description)}" />
    <meta property="og:image" content="${SITE}/og-image.png" />
    <meta property="og:image:width" content="2400" />
    <meta property="og:image:height" content="1260" />
    <meta property="og:image:alt" content="${attr(page.title)}" />
    <meta property="og:locale" content="${OG_LOCALE[lng]}" />
    ${languages.filter((l) => l !== lng).map((l) => `<meta property="og:locale:alternate" content="${OG_LOCALE[l]}" />`).join("\n    ")}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${attr(page.title)}" />
    <meta name="twitter:description" content="${attr(page.description)}" />
    <meta name="twitter:image" content="${SITE}/og-image.png" />
    <script type="application/ld+json">${json(structured)}</script>`;

  const html = template
    .replace(/<html lang="[^"]*"/, `<html lang="${lng}"`)
    .replace(/<title>[^<]*<\/title>/, `<title>${attr(page.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${attr(page.description)}" />`)
    .replace("<!--head-->", head)
    .replace("<!--app-->", page.html);
  const dir = `${dist}${path(lng).slice(1)}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}index.html`, html);
  console.log(`prerendered ${path(lng)} (${Math.round(html.length / 1024)} KB)`);
}

// /privacy and /terms: English pages (linked from Google's OAuth consent screen and the app).
for (const doc of legalDocs) {
  const page = await renderLegal(doc);
  const head = `<link rel="canonical" href="${SITE}/${doc}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="spottie" />
    <meta property="og:url" content="${SITE}/${doc}" />
    <meta property="og:title" content="${attr(page.title)}" />
    <meta property="og:description" content="${attr(page.description)}" />
    <meta property="og:image" content="${SITE}/og-image.png" />
    <meta name="twitter:card" content="summary_large_image" />`;
  const html = template
    .replace(/<html lang="[^"]*"/, `<html lang="en"`)
    .replace(/<title>[^<]*<\/title>/, `<title>${attr(page.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${attr(page.description)}" />`)
    .replace("<!--head-->", head)
    .replace("<!--app-->", page.html);
  mkdirSync(`${dist}${doc}`, { recursive: true });
  writeFileSync(`${dist}${doc}/index.html`, html);
  console.log(`prerendered /${doc} (${Math.round(html.length / 1024)} KB)`);
}

const today = new Date().toISOString().slice(0, 10);
const links = languages.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${url(l)}"/>`).join("") + `<xhtml:link rel="alternate" hreflang="x-default" href="${url("en")}"/>`;
writeFileSync(
  `${dist}sitemap.xml`,
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${languages.map((l) => `  <url><loc>${url(l)}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>${l === "en" ? "1.0" : "0.9"}</priority>${links}</url>`).join("\n")}
${legalDocs.map((d) => `  <url><loc>${SITE}/${d}</loc><lastmod>${today}</lastmod><changefreq>yearly</changefreq><priority>0.3</priority></url>`).join("\n")}
</urlset>
`,
);
writeFileSync(`${dist}robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log("wrote sitemap.xml and robots.txt");
