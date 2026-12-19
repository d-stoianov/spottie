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
export const MAYBE_MARGIN = 0.12;
const MAYBE_FLOOR = 0.28;
const MAYBE_LIMIT = 60;

/**
 * Weak faces (small or low detector confidence, which the worker keeps since it indexes down to 20 px / 0.3)
 * match less reliably, so their scores count for less: they mostly land in "maybe you?" unless very close.
 */
const WEAK_FACE_DET = 0.5;
const WEAK_FACE_PX = 32;
const WEAK_FACE_PENALTY = 0.1;

/**
 * Query expansion: the best matches carry this event's light, makeup and angles. Faces scoring at least
 * ANCHOR_MARGIN over the threshold (at most ANCHORS of them) are averaged with the selfie and the album is
 * searched again; a photo keeps the better of its two scores.
 */
const ANCHOR_MARGIN = 0.08;
const ANCHORS = 5;

// A type (not an interface) so Prisma accepts it as JSON.
export type MatchResult = {
  photoId: string;
  score: number;
  /** The face in the photo that matched best (the guest, if it's them). Absent on older sessions. */
  faceId?: string;
  /** Below the album's threshold but close: shown apart as "maybe you?". Absent on sessions made before this existed. */
  maybe?: true;
  /** The guest said "that's me" to a maybe. */
  confirmed?: true;
  /** The guest said "not me": hidden, and kept so a later search doesn't bring it back. */
  rejected?: true;
};

type Vec = number[];
const literal = (v: Vec) => `[${v.join(",")}]`;

function normalize(v: Vec): Vec {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}

/** Weighted mean of unit vectors, normalized. */
function blend(parts: { v: Vec; w: number }[]): Vec {
  const out = new Array<number>(parts[0]!.v.length).fill(0);
  for (const { v, w } of parts) for (let i = 0; i < out.length; i++) out[i]! += v[i]! * w;
  return normalize(out);
}

async function faceEmbeddings(faceIds: string[]): Promise<Vec[]> {
  if (!faceIds.length) return [];
  const rows = await prisma.$queryRaw<{ e: string }[]>`
    SELECT embedding::text AS e FROM faces WHERE id = ANY(${faceIds}::uuid[])`;
  return rows.map((r) => JSON.parse(r.e) as Vec);
}

/**
 * Exact cosine search over one album's faces. Albums hold at most tens of thousands of faces,
 * so a filtered sequential scan is fast and has perfect recall. Each face scores its best cosine
 * against the query vectors, minus the weak-face penalty; each photo keeps its best face.
 */
async function scoreAlbum(albumId: string, queries: Vec[], floor: number) {
  const [a, b = a] = queries.map(literal);
  const rows = await prisma.$queryRaw<{ photo_id: string; face_id: string; score: number }[]>`
    SELECT DISTINCT ON (photo_id) photo_id::text, face_id::text, score::float8 FROM (
      SELECT photo_id, id AS face_id,
        greatest(1 - (embedding <=> ${a}::vector), 1 - (embedding <=> ${b}::vector))
        - CASE WHEN det_score < ${WEAK_FACE_DET}::float8
            OR least((bbox->>2)::float - (bbox->>0)::float, (bbox->>3)::float - (bbox->>1)::float) < ${WEAK_FACE_PX}::float8
          THEN ${WEAK_FACE_PENALTY}::float8 ELSE 0 END AS score
      FROM faces
      WHERE album_id = ${albumId}
    ) s
    WHERE score >= ${floor}::float8
    ORDER BY photo_id, score DESC`;
  return rows.sort((x, y) => y.score - x.score);
}

const floorFor = (threshold: number) => Math.min(threshold, Math.max(MAYBE_FLOOR, threshold - MAYBE_MARGIN));

/** Faces sure enough to search with: the guest's own face in their best photos. */
const anchorsOf = (rows: { face_id: string; score: number }[], threshold: number) =>
  rows.filter((r) => r.score >= threshold + ANCHOR_MARGIN).slice(0, ANCHORS).map((r) => r.face_id);

/** Splits scored photos into sure matches and the best MAYBE_LIMIT near misses. */
function tier(rows: { photo_id: string; face_id: string; score: number }[], threshold: number): MatchResult[] {
  const sure: MatchResult[] = [];
  const maybe: MatchResult[] = [];
  for (const r of rows) {
    const base = { photoId: r.photo_id, faceId: r.face_id, score: Math.round(r.score * 1000) / 1000 };
    if (r.score >= threshold) sure.push(base);
    else if (maybe.length < MAYBE_LIMIT) maybe.push({ ...base, maybe: true });
  }
  return [...sure, ...maybe];
}

/**
 * Photos of the guest in the selfie. Photos scoring at or above the threshold are matches; those within
 * MAYBE_MARGIN below it come back flagged `maybe`, so a guest can still claim a photo the strict cut-off missed.
 */
export async function findMatches(albumId: string, selfie: Vec, threshold: number): Promise<MatchResult[]> {
  const floor = floorFor(threshold);
  let rows = await scoreAlbum(albumId, [selfie], floor);
  const anchors = await faceEmbeddings(anchorsOf(rows, threshold));
  if (anchors.length) {
    // Half selfie, half this event's look of the guest.
    const expanded = blend([{ v: selfie, w: anchors.length }, ...anchors.map((v) => ({ v, w: 1 }))]);
    rows = await scoreAlbum(albumId, [selfie, expanded], floor);
  }
  return tier(rows, threshold);
}

/**
 * The guest answered "is this you?" on a maybe-photo. "Not me" hides it for good. "That's me" makes it a
 * match, and its face joins the guest's best faces to search the album again: new photos are added,
 * nothing already shown is taken away. The selfie isn't kept, so the search runs on faces from the album.
 */
export async function answerMaybe(albumId: string, results: MatchResult[], photoId: string, isMe: boolean, threshold: number): Promise<MatchResult[]> {
  const hit = results.find((r) => r.photoId === photoId && r.maybe);
  if (!hit) return results;
  if (!isMe) return results.map((r) => (r === hit ? { photoId: r.photoId, score: r.score, faceId: r.faceId, rejected: true as const } : r));

  const confirmed: MatchResult = { photoId: hit.photoId, score: hit.score, faceId: hit.faceId, confirmed: true };
  const next = results.map((r) => (r === hit ? confirmed : r));
  if (!hit.faceId) return next; // a session from before faces were recorded: no search to refine

  // Anchors: the confirmed face, other confirmed faces, then the best sure matches.
  const others = next.filter((r) => r.faceId && r !== confirmed && (r.confirmed || (!r.maybe && !r.rejected)))
    .sort((x, y) => Number(!!y.confirmed) - Number(!!x.confirmed));
  const [own] = await faceEmbeddings([hit.faceId]);
  if (!own) return next;
  const rest = await faceEmbeddings(others.slice(0, ANCHORS).map((r) => r.faceId!));
  const expanded = blend([own, ...rest].map((v) => ({ v, w: 1 })));
  const found = tier(await scoreAlbum(albumId, [own, expanded], floorFor(threshold)), threshold);

  const known = new Map(next.map((r) => [r.photoId, r]));
  for (const r of found) {
    const old = known.get(r.photoId);
    if (!old || (old.maybe && !r.maybe)) known.set(r.photoId, r); // new, or a maybe the new search is sure of
  }
  const rank = (r: MatchResult) => (r.rejected ? 2 : r.maybe ? 1 : 0);
  let maybes = 0;
  return [...known.values()]
    .sort((x, y) => rank(x) - rank(y) || y.score - x.score)
    .filter((r) => !r.maybe || ++maybes <= MAYBE_LIMIT);
}
