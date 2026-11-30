import { ErrorRequestHandler } from "express";
import { ApiError } from "../utils/api-error.js";
import { ApiResponse } from "../types/common.types.js";

/** 4xx errors thrown by Express's body parsers (invalid JSON, too large, ...). */
const bodyParserStatus = (error: unknown): number | undefined => {
  if (!(error instanceof Error) || !("type" in error) || !("status" in error)) return undefined;
  const status = Number(error.status);
  return status >= 400 && status < 500 ? status : undefined;
};

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  request,
  response,
  _next,
) => {
  const parserStatus = bodyParserStatus(error);
  const statusCode =
    error instanceof ApiError ? error.statusCode : (parserStatus ?? 500);
  // Only messages written for users are sent. Anything else (SQL, provider or library
  // errors) is logged below and replaced.
  const message =
    error instanceof ApiError
      ? error.message
      : parserStatus === 413
        ? "Request is too large."
        : parserStatus
          ? "The request could not be read."
          : "Something went wrong. Please try again.";

  if (statusCode >= 500) {
    console.error(`${request.method} ${request.path} failed:`, error);
    request.logger
      .error({
        message: "Unhandled request error",
        eventName: "system.request.failed",
        attributes: {
          "http.route": request.path,
          "http.method": request.method,
          "http.status_code": statusCode,
          "error.type": error instanceof Error ? error.name : "unknown",
        },
      })
      .catch(() => {});
  }

  response.status(statusCode).json({
    success: false,
    message,
  } satisfies ApiResponse<never>);
};
