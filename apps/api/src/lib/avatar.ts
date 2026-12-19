import sharp from "sharp";
import { nanoid } from "nanoid";
import { prisma } from "@spottie/db";
import { deleteKeys, presignGet, putObject } from "./storage";

export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"];
export const MAX_AVATAR_BYTES = 8 * 1024 * 1024;

/** The URL a client shows: the uploaded photo (signed, a day) or the Google picture; null means initials. */
export async function avatarUrl(user: { avatarKey: string | null; image: string | null }) {
  if (user.avatarKey) return presignGet(user.avatarKey, { expiresIn: 24 * 3600 });
  return user.image ?? null;
}

/** Store an uploaded photo as a 256px square JPEG and make it the user's avatar. */
export async function saveUploadedAvatar(userId: string, input: Buffer, previousKey: string | null) {
  const jpg = await sharp(input, { failOn: "none" })
    .rotate() // EXIF orientation
    .resize(256, 256, { fit: "cover", position: "attention" })
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer();
  const key = `avatars/${userId}/${nanoid(10)}.jpg`;
  await putObject(key, jpg, "image/jpeg");
  await prisma.user.update({ where: { id: userId }, data: { avatarKey: key } });
  if (previousKey) await deleteKeys([previousKey]).catch(() => {});
  return key;
}

/** Google's current profile picture for an access token, at 256px; null if Google has none. */
export async function fetchGooglePicture(accessToken: string): Promise<string | null> {
  const res = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const { picture } = (await res.json()) as { picture?: string };
  // Google picture URLs end in a size directive like "=s96-c"; ask for a sharper one.
  return picture ? picture.replace(/=s\d+-c$/, "=s256-c") : null;
}
