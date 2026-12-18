import i18n from "@/i18n";
import { ApiError } from "./api";

/** Translated message for an error: API errors with a known `code` use `errors.<code>`. */
export function apiErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code && i18n.exists(`errors.${error.code}`)) {
    return i18n.t(`errors.${error.code}`, error.params);
  }
  return error instanceof Error ? error.message : String(error);
}
