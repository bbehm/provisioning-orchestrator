import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { ProvisioningService } from '../provisioning/provisioning.service.js';
import { ErrorReporterService } from '../errors/error-reporter.service.js';

@Processor('provisioning')
export class ProvisioningProcessor extends WorkerHost {
  private readonly logger = new Logger(ProvisioningProcessor.name);

  constructor(
    private readonly provisioningService: ProvisioningService,
    private readonly errorReporter: ErrorReporterService,
  ) {
    super();
  }

  async process(job: Job<{ requestId: string }>): Promise<void> {
    this.logger.log(
      `Processing job ${job.id} for request ${job.data.requestId}`,
    );

    try {
      await this.provisioningService.executeProvisioning(job.data.requestId);
      this.logger.log(`Job ${job.id} completed`);
    } catch (error) {
      this.errorReporter.report(error, {
        operation: 'process_job',
        jobId: job.id,
        requestId: job.data.requestId,
        attemptsMade: job.attemptsMade,
      });
      throw error; // Re-throw so BullMQ can handle retries
    }
  }
}
