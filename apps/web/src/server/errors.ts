export type ErrorEnvelope = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  toEnvelope(): ErrorEnvelope {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.details === undefined ? {} : { details: this.details }),
      },
    };
  }
}

export const unauthorized = () => new ApiError(401, "UNAUTHORIZED", "Authentication is required");

export const notFound = (code = "NOT_FOUND") =>
  new ApiError(404, code, "The requested resource was not found");

export const forbidden = (code = "FORBIDDEN") =>
  new ApiError(403, code, "You do not have permission to perform this action");

export const validationFailed = (details: unknown) =>
  new ApiError(422, "VALIDATION_FAILED", "The request is invalid", details);

export const conflict = (code: string, message: string) => new ApiError(409, code, message);
