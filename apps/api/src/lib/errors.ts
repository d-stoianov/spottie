import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";

/**
 * An HTTP error with a stable `code` the web app translates (packages/ui/src/i18n,
 * keys `errors.<code>`); `message` is the English fallback.
 */
export class AppError extends HTTPException {
  constructor(
    status: ContentfulStatusCode,
    public code: string,
    message: string,
    public params: Record<string, string | number> = {},
  ) {
    super(status, { message });
  }
}
