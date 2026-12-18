// Allow the app's origin to upload straight to the bucket from the browser.
// Usage: pnpm --filter @spottie/api storage:cors [extra-origin ...]
import { env } from "../env";
import { configureCors } from "../lib/storage";

const origins = [new URL(env.APP_URL).origin, ...process.argv.slice(2)];
await configureCors(origins);
console.log(`Bucket ${env.S3_BUCKET}: CORS allows ${origins.join(", ")}`);
