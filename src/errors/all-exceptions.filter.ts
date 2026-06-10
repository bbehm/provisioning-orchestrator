import {
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';
import { ErrorReporterService } from './error-reporter.service.js';

/**
 * Global exception filter that catches any unhandled exception,
 * reports it via ErrorReporterService, and returns a safe response.
 */
@Catch()
export class AllExceptionsFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(
    private readonly errorReporter: ErrorReporterService,
    httpAdapterHost: HttpAdapterHost,
  ) {
    super(httpAdapterHost.httpAdapter);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<{ method?: string; url?: string }>();

    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    // Only report unexpected (5xx) errors to the error tracking service.
    // 4xx errors are expected client mistakes, not bugs.
    if (status >= 500) {
      this.errorReporter.report(exception, {
        method: request?.method,
        url: request?.url,
        statusCode: status,
      });
    }

    super.catch(exception, host);
  }
}
