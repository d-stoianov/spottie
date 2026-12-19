import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { MAX_PHOTO_BYTES } from "@spottie/shared";
import { mimeFromName } from "../lib/storage";

const OK_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

function isPrivate(ip: string) {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return isPrivate(v.slice(7));
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
  }
  const [a, b] = ip.split(".").map(Number) as [number, number];
  return (
    a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  );
}

/** Reject URLs that point at loopback, private or link-local hosts (SSRF guard). */
async function assertPublicUrl(raw: string) {
  const url = new URL(raw);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`Unsupported URL: ${raw}`);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".internal") || host.endsWith(".local")) throw new Error(`Blocked host: ${host}`);
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivate(a.address))) throw new Error(`Blocked host: ${host}`);
  return url;
}

/** Download a user-supplied image URL with SSRF checks on every redirect and a size cap. */
export async function fetchImage(input: string, maxBytes = MAX_PHOTO_BYTES) {
  let url = await assertPublicUrl(input);
  let res: Response | null = null;
  for (let hop = 0; hop < 5; hop++) {
    res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(60_000) });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      url = await assertPublicUrl(new URL(location, url).toString());
      continue;
    }
    break;
  }
  if (!res || !res.ok) throw new Error(`HTTP ${res?.status} for ${input}`);
  const declared = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  const name = decodeURIComponent(url.pathname.split("/").pop() || "photo");
  const mime = OK_TYPES.has(declared) ? declared : mimeFromName(name);
  if (!mime) return null;
  if (Number(res.headers.get("content-length") ?? 0) > maxBytes) throw new Error(`Too large: ${input}`);
  const body = Buffer.from(await res.arrayBuffer());
  if (body.length > maxBytes) throw new Error(`Too large: ${input}`);
  return { body, mime, name };
}
