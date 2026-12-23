export class AppError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(
    code: string,
    httpStatus: number,
    message: string,
    fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.fieldErrors = fieldErrors;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
