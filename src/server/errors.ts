export type ErrorCode = "not_found" | "conflict" | "invalid" | "unavailable" | "signed_out" | "forbidden" | "consent_needed";

/** The message is safe to show to a user. Anything else that is thrown is not. */
export class AppError extends Error {
  constructor(readonly code: ErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "AppError";
  }
}

const SQL_CODES: Record<string, ErrorCode> = { TU403: "consent_needed", TU404: "not_found", TU409: "conflict", TU422: "invalid" };

export function fromDbError(error: { code?: string; message: string }): AppError {
  const code = error.code ? SQL_CODES[error.code] : undefined;
  return code
    ? new AppError(code, error.message)
    : new AppError("unavailable", "Something went wrong. Please try again.", { cause: error });
}
