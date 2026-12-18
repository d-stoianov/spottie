import { prisma } from "@spotme/db";
import { HTTPException } from "hono/http-exception";
import { env } from "../env";

interface WorkerFace {
  embedding: number[];
  det_score: number;
  bbox: [number, number, number, number];
}

/** Ask the face worker for the embedding of the most prominent face in a selfie. */
export async function embedSelfie(image: Blob): Promise<number[]> {
  const form = new FormData();
  form.set("image", image, "selfie.jpg");
  let res: Response;
  try {
    res = await fetch(`${env.FACE_WORKER_URL}/embed`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.WORKER_TOKEN}` },
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
  } catch (err) {
    console.error("[match] face worker unreachable:", err);
    throw new HTTPException(503, { message: "Face matching is starting up, try again in a minute." });
  }
  if (res.status === 400) throw new HTTPException(400, { message: "Could not read that image." });
  if (!res.ok) throw new HTTPException(502, { message: "Face matching failed, please try again." });
  const { faces } = (await res.json()) as { faces: WorkerFace[] };
  if (!faces.length) throw new HTTPException(422, { message: "We couldn't find a face in your selfie. Try again in better light." });
  const area = (f: WorkerFace) => (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1]);
  return faces.reduce((a, b) => (area(b) > area(a) ? b : a)).embedding;
}

/**
 * Exact cosine search over one album's faces. Albums hold at most tens of
 * thousands of faces, so a filtered sequential scan is fast and has perfect recall.
 */
export async function findMatches(albumId: string, embedding: number[], threshold: number) {
  const vector = `[${embedding.join(",")}]`;
  const rows = await prisma.$queryRaw<{ photo_id: string; score: number }[]>`
    SELECT photo_id::text, max(1 - (embedding <=> ${vector}::vector))::float8 AS score
    FROM faces
    WHERE album_id = ${albumId}
    GROUP BY photo_id
    HAVING max(1 - (embedding <=> ${vector}::vector)) >= ${threshold}
    ORDER BY score DESC
    LIMIT 5000`;
  return rows.map((r) => ({ photoId: r.photo_id, score: Math.round(r.score * 1000) / 1000 }));
}
