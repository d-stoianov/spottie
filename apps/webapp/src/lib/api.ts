import i18n from "@/i18n";
import { API_URL } from "./urls";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Stable error code from the API, translated via `errors.<code>`. */
    public code?: string,
    public params: Record<string, string | number> = {},
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(`${API_URL}/api${path}`, {
    credentials: "include",
    ...rest,
    headers: json !== undefined ? { "Content-Type": "application/json", ...headers } : headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const b = body as { error?: string; code?: string; params?: Record<string, string | number> };
    throw new ApiError(res.status, b.error ?? `Request failed (${res.status})`, b.code, b.params);
  }
  return body as T;
}

/** PUT a file to a presigned URL with upload progress (fetch can't report it). */
export function putWithProgress(url: string, file: Blob, headers: Record<string, string>, onProgress?: (loaded: number) => void, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
    const xhr = new XMLHttpRequest();
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => onProgress?.(e.loaded);
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`${i18n.t("upload.failed")} (${xhr.status})`)));
    xhr.onerror = () => reject(new Error(i18n.t("upload.corsError")));
    xhr.send(file);
  });
}
