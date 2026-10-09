import { ApiError, NETWORK_ERROR_MESSAGE, toApiError } from "./errors";

/**
 * Browser-side fetcher. All calls go to our own origin (`/api/backend/*`), where a
 * Next.js route handler attaches the httpOnly access token and refreshes it when
 * needed. Tokens are therefore never readable by client-side JavaScript.
 */
export const API_PREFIX = "/api/backend";

type Json = Record<string, unknown> | unknown[];

export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: Json | FormData;
  query?: Record<string, string | number | boolean | undefined | null>;
}

function buildUrl(path: string, query?: RequestOptions["query"]): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  const url = `${API_PREFIX}${clean}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, query, headers, ...rest } = options;
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(buildUrl(path, query), {
      ...rest,
      headers: {
        Accept: "application/json",
        ...(body && !isForm ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError(0, NETWORK_ERROR_MESSAGE, "network_error");
  }
  if (!res.ok) throw await toApiError(res);
  if (res.status === 204 || res.status === 205) return undefined as T;
  return (await res.json()) as T;
}
