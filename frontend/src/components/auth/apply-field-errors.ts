import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

import { ApiError } from "@/lib/api/errors";

/** Map DRF field errors onto react-hook-form fields; returns the top-level message. */
export function applyFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): string | null {
  if (!(error instanceof ApiError)) return null;
  let matched = false;
  for (const field of fields) {
    const messages = error.fieldErrors[field as string];
    if (messages?.length) {
      setError(field, { type: "server", message: messages[0] });
      matched = true;
    }
  }
  return matched ? null : error.message;
}
