import { prisma } from "@spottie/db";

// A tiny durable queue on Postgres. The Python face worker claims jobs from
// the same table with the same SQL, so keep both sides in sync.

export const QUEUES = { faceProcess: "face.process", importRun: "import.run" } as const;

export async function enqueue(queue: string, payloads: object[], maxAttempts = 3) {
  if (!payloads.length) return;
  await prisma.job.createMany({ data: payloads.map((payload) => ({ queue, payload, maxAttempts })) });
}

interface ClaimedJob {
  id: bigint;
  payload: unknown;
  attempts: number;
  max_attempts: number;
}

export async function claim(queue: string): Promise<ClaimedJob | null> {
  const rows = await prisma.$queryRaw<ClaimedJob[]>`
    UPDATE jobs SET status = 'RUNNING', locked_at = now(), attempts = attempts + 1, updated_at = now()
    WHERE id = (
      SELECT id FROM jobs
      WHERE queue = ${queue}
        AND ((status = 'QUEUED' AND run_at <= now())
          OR (status = 'RUNNING' AND locked_at < now() - interval '30 minutes'))
      ORDER BY run_at, id
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING id, payload, attempts, max_attempts`;
  return rows[0] ?? null;
}

export async function complete(id: bigint) {
  await prisma.job.update({ where: { id }, data: { status: "DONE", lockedAt: null } });
}

/** Returns true when the job gave up for good. */
export async function fail(job: ClaimedJob, error: unknown): Promise<boolean> {
  const message = error instanceof Error ? error.message : String(error);
  const final = job.attempts >= job.max_attempts;
  await prisma.job.update({
    where: { id: job.id },
    data: final
      ? { status: "FAILED", lockedAt: null, lastError: message }
      : { status: "QUEUED", lockedAt: null, lastError: message, runAt: new Date(Date.now() + job.attempts * 30_000) },
  });
  return final;
}

export function runLoop(queue: string, handler: (payload: any) => Promise<void>, onFinalFailure?: (payload: any, error: unknown) => Promise<void>) {
  let stopped = false;
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  (async () => {
    while (!stopped) {
      let job: ClaimedJob | null = null;
      try {
        job = await claim(queue);
        if (!job) {
          await sleep(1500);
          continue;
        }
        await handler(job.payload);
        await complete(job.id);
      } catch (err) {
        console.error(`[jobs] ${queue} job ${job?.id ?? "?"} failed:`, err);
        if (job) {
          const final = await fail(job, err).catch(() => false);
          if (final) await onFinalFailure?.(job.payload, err).catch(() => {});
        } else {
          await sleep(5000);
        }
      }
    }
  })();
  return () => {
    stopped = true;
  };
}
