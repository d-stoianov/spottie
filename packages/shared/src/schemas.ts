import { z } from "zod";
import { ACCEPTED_IMAGE_TYPES, MAX_PHOTO_BYTES, MAX_ZIP_BYTES } from "./plans";

export const createAlbumSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional(),
  eventDate: z.coerce.date().optional(),
});

/** Creating an album may ask for the sample photos (the "Try it free" demo album). */
export const createAlbumRequestSchema = createAlbumSchema.extend({ sample: z.boolean().optional() });

export const updateAlbumSchema = createAlbumSchema.partial().extend({
  isPublic: z.boolean().optional(),
  guestBrowse: z.boolean().optional(),
  matchThreshold: z.number().min(0.2).max(0.8).optional(),
  coverPhotoId: z.string().uuid().nullable().optional(),
});

export const presignPhotosSchema = z.object({
  files: z
    .array(
      z.object({
        name: z.string().min(1).max(500),
        type: z.enum(ACCEPTED_IMAGE_TYPES),
        size: z.number().int().positive().max(MAX_PHOTO_BYTES),
      }),
    )
    .min(1)
    .max(100),
});

export const completePhotosSchema = z.object({
  photoIds: z.array(z.string().uuid()).min(1).max(100),
});

export const presignZipSchema = z.object({
  name: z.string().min(1).max(500),
  size: z.number().int().positive().max(MAX_ZIP_BYTES),
});

/** What the Google Picker returned: one folder, or picked photo files (drive.file grants exactly those). */
const driveSelection = {
  folderId: z.string().regex(/^[\w-]{10,}$/).optional(),
  fileIds: z.array(z.string().regex(/^[\w-]{10,}$/)).min(1).max(2000).optional(),
};

/** What the Dropbox Chooser returned: a folder's shared link, or photos with temporary direct links. */
const dropboxSelection = {
  url: z.string().url().optional(),
  files: z.array(z.object({ url: z.string().url(), name: z.string().min(1).max(300) })).min(1).max(2000).optional(),
};

export const createImportSchema = z.discriminatedUnion("source", [
  z.object({ source: z.literal("ZIP"), key: z.string().min(1), name: z.string().optional() }),
  z.object({ source: z.literal("URLS"), urls: z.array(z.string().url()).min(1).max(2000) }),
  z.object({ source: z.literal("GOOGLE_DRIVE"), ...driveSelection }),
  z.object({ source: z.literal("GOOGLE_PHOTOS"), sessionId: z.string().min(1).max(200) }),
  z.object({ source: z.literal("DROPBOX"), ...dropboxSelection }),
  z.object({ source: z.literal("ICLOUD"), url: z.string().url() }),
]);

/** Import into a new album: a Drive folder (album named after it) or a Google Photos selection. */
export const importToNewAlbumSchema = z.discriminatedUnion("source", [
  z.object({ source: z.literal("GOOGLE_DRIVE"), ...driveSelection, name: z.string().trim().max(120).optional() }),
  z.object({ source: z.literal("GOOGLE_PHOTOS"), sessionId: z.string().min(1).max(200), name: z.string().trim().max(120).optional() }),
  z.object({ source: z.literal("DROPBOX"), ...dropboxSelection, name: z.string().trim().max(120).optional() }),
]);

export type CreateAlbumInput = z.infer<typeof createAlbumSchema>;
export type UpdateAlbumInput = z.infer<typeof updateAlbumSchema>;
export type PresignPhotosInput = z.infer<typeof presignPhotosSchema>;
export type CreateImportInput = z.infer<typeof createImportSchema>;

/** A guest's answer to "is this you?" on a maybe-photo. */
export const answerMaybeSchema = z.object({
  photoId: z.string().uuid(),
  isMe: z.boolean(),
});
