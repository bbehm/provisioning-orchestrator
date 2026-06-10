import { Global, Module } from '@nestjs/common';
import { ErrorReporterService } from './error-reporter.service.js';

@Global()
@Module({
  providers: [ErrorReporterService],
  exports: [ErrorReporterService],
})
export class ErrorsModule {}
