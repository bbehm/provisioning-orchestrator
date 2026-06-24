import { Injectable, Logger } from '@nestjs/common';

/**
 * Centralized error reporting service.
 *
 * In production, replace the body of `report()` with a call to a third-party
 * error tracking service such as Sentry, Datadog, or Bugsnag:
 *
 *   Sentry.captureException(error, { extra: context });
 *
 * This abstraction keeps the rest of the codebase decoupled from the specific
 * vendor so it can be swapped without touching business logic.
 */
@Injectable()
export class ErrorReporterService {
  private readonly logger = new Logger(ErrorReporterService.name);

  /**
   * Report an error with optional structured context.
   * @param error  The caught error or exception
   * @param context  Additional metadata (request IDs, user info, etc.)
   */
  report(error: unknown, context?: Record<string, unknown>): void {
    const message = error instanceof Error ? error.message : String(error);
    const stack = error instanceof Error ? error.stack : undefined;

    // TODO: Send to third-party error tracking service (e.g. Sentry)
    // Sentry.captureException(error, { extra: context });
    // TODO: Add structured logging format (JSON) with correlation IDs for better traceability

    this.logger.error(`[ErrorReporter] ${message}`, stack);

    if (context && Object.keys(context).length > 0) {
      this.logger.error(`[ErrorReporter] Context: ${JSON.stringify(context)}`);
    }
  }
}
