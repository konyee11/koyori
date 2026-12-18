export type AppErrorCode =
    | "VALIDATION_ERROR"
    | "UNAUTHENTICATED"
    | "ONBOARDING_REQUIRED"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "CONFLICT"
    | "RATE_LIMITED"
    | "UPSTREAM_UNAVAILABLE"
    | "INTERNAL_ERROR";

export type ActionResult<T> =
    | { success: true; data: T }
    | {
          success: false;
          error: { code: AppErrorCode; message: string; fieldErrors?: Record<string, string[]> };
      };
