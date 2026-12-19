import { prisma } from "@spottie/db";
import { AppError } from "./errors";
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
    throw new AppError(503, "WORKER_STARTING", "Face matching is starting up, try again in a minute.");
  }
  if (res.status === 400) throw new AppError(400, "BAD_IMAGE", "Could not read that image.");
  if (!res.ok) throw new AppError(502, "MATCH_FAILED", "Face matching failed, please try again.");
  const { faces } = (await res.json()) as { faces: WorkerFace[] };
  if (!faces.length) throw new AppError(422, "NO_FACE", "We couldn't find a face in your selfie. Try again in better light.");
  const area = (f: WorkerFace) => (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1]);
  return faces.reduce((a, b) => (area(b) > area(a) ? b : a)).embedding;
}

/** How far below the album's threshold a face still counts as a "maybe you?" result, and how many to show. */
export const MAYBE_MARGIN = 0.08;
const MAYBE_FLOOR = 0.28;
const MAYBE_LIMIT = 60;

// A type (not an interface) so Prisma accepts it as JSON.
export type MatchResult = {
  photoId: string;
  score: number;
  /** Below the album's threshold but close: shown apart as "maybe you?". Absent on sessions made before this existed. */
  maybe?: true;
};

/**
 * Exact cosine search over one album's faces. Albums hold at most tens of
 * thousands of faces, so a filtered sequential scan is fast and has perfect recall.
 * Photos scoring at or above the threshold are matches; those within MAYBE_MARGIN below it come back flagged
 * `maybe` (the best MAYBE_LIMIT of them), so a guest can still claim a photo the strict cut-off missed.
 */
export async function findMatches(albumId: string, embedding: number[], threshold: number): Promise<MatchResult[]> {
  const vector = `[${embedding.join(",")}]`;
  const floor = Math.min(threshold, Math.max(MAYBE_FLOOR, threshold - MAYBE_MARGIN));
  const rows = await prisma.$queryRaw<{ photo_id: string; score: number }[]>`
    SELECT photo_id::text, max(1 - (embedding <=> ${vector}::vector))::float8 AS score
    FROM faces
    WHERE album_id = ${albumId}
    GROUP BY photo_id
    HAVING max(1 - (embedding <=> ${vector}::vector)) >= ${floor}
    ORDER BY score DESC
    LIMIT 5000`;
  const sure: MatchResult[] = [];
  const maybe: MatchResult[] = [];
  for (const r of rows) {
    const score = Math.round(r.score * 1000) / 1000;
    if (r.score >= threshold) sure.push({ photoId: r.photo_id, score });
    else if (maybe.length < MAYBE_LIMIT) maybe.push({ photoId: r.photo_id, score, maybe: true });
  }
  return [...sure, ...maybe];
}
