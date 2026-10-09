export type FieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: FieldErrors;

  constructor(status: number, message: string, code = "error", fieldErrors: FieldErrors = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export const NETWORK_ERROR_MESSAGE =
  "ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید.";

export const GENERIC_ERROR_MESSAGE = "خطای غیرمنتظره‌ای رخ داد. لطفاً کمی بعد دوباره تلاش کنید.";

function normalizeFieldErrors(raw: unknown): FieldErrors {
  if (!raw || typeof raw !== "object") return {};
  const out: FieldErrors = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(value)) out[key] = value.map(String);
    else if (typeof value === "string") out[key] = [value];
  }
  return out;
}

export async function toApiError(res: Response): Promise<ApiError> {
  let body: { detail?: string; code?: string; errors?: unknown } = {};
  try {
    body = await res.json();
  } catch {
    // Non-JSON error (proxy/HTML); fall through to the generic message.
  }
  return new ApiError(
    res.status,
    body.detail || GENERIC_ERROR_MESSAGE,
    body.code,
    normalizeFieldErrors(body.errors),
  );
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof TypeError) return NETWORK_ERROR_MESSAGE;
  return GENERIC_ERROR_MESSAGE;
}
