import pLimit from "p-limit";
import { ingestPhoto } from "../lib/ingest";
import { fetchImage } from "./fetch-image";
import type { ImportContext } from "./runner";

export async function runUrlImport(ctx: ImportContext) {
  const { urls } = ctx.imp.params as { urls: string[] };
  await ctx.progress({ total: urls.length });
  const limit = pLimit(4);
  await Promise.all(
    urls.map((url) =>
      limit(async () => {
        if (!ctx.reserve()) return ctx.progress({ skipped: 1 });
        try {
          const img = await fetchImage(url, ctx.maxPhotoBytes);
          if (!img) {
            ctx.release();
            return ctx.progress({ skipped: 1 });
          }
          await ingestPhoto({ albumId: ctx.imp.albumId, importId: ctx.imp.id, name: img.name, mimeType: img.mime, body: img.body });
          await ctx.progress({ imported: 1 });
        } catch (err) {
          ctx.release();
          console.warn("[import:urls]", err instanceof Error ? err.message : err);
          await ctx.progress({ failed: 1 });
        }
      }),
    ),
  );
}
