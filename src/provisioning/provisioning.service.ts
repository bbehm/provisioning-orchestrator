import { Injectable, Inject, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { Subject } from 'rxjs';
import {
  ProvisioningRequest,
  ProvisioningStatus,
} from './entities/provisioning-request.entity.js';
import { CreateProvisioningRequestDto } from './dto/create-provisioning-request.dto.js';
import { GPU_INSTANCES_PROVIDER } from '../gpu-instances/gpu-instances-provider.interface.js';
import type { GpuInstancesProvider } from '../gpu-instances/gpu-instances-provider.interface.js';
import { ErrorReporterService } from '../errors/error-reporter.service.js';
import {
  ProvisioningError,
  ProvisioningTimeoutError,
  GpuProviderError,
} from '../errors/provisioning-errors.js';

@Injectable()
export class ProvisioningService {
  private readonly logger = new Logger(ProvisioningService.name);
  readonly updates$ = new Subject<ProvisioningRequest>();

  private async emitUpdate(id: string): Promise<void> {
    const updated = await this.requestRepo.findOneBy({ id });
    if (updated) this.updates$.next(updated);
  }

  constructor(
    @InjectRepository(ProvisioningRequest)
    private readonly requestRepo: Repository<ProvisioningRequest>,
    @InjectQueue('provisioning')
    private readonly provisioningQueue: Queue,
    @Inject(GPU_INSTANCES_PROVIDER)
    private readonly gpuInstancesProvider: GpuInstancesProvider,
    private readonly errorReporter: ErrorReporterService,
  ) {}

  async create(
    dto: CreateProvisioningRequestDto,
  ): Promise<ProvisioningRequest> {
    // TODO: Add idempotency protection - check for existing requests with same parameters
    // to prevent duplicate provisioning. Consider using an idempotency key (client-provided
    // or hash of team+env+gpuType+count) and database unique constraint.
    const request = this.requestRepo.create(dto);
    const saved = await this.requestRepo.save(request);

    // TODO: Use database transaction to ensure atomicity - if queue.add fails,
    // rollback the database save to prevent orphaned PENDING requests.
    try {
      await this.provisioningQueue.add('provision', { requestId: saved.id });
    } catch (error) {
      this.errorReporter.report(error, {
        operation: 'queue_add',
        requestId: saved.id,
        team: dto.team,
        gpuType: dto.gpuType,
      });
      await this.requestRepo.update(saved.id, {
        status: ProvisioningStatus.FAILED,
        failureReason: 'Failed to enqueue provisioning job',
      });
      await this.emitUpdate(saved.id);
      throw new ProvisioningError(
        'Failed to enqueue provisioning job',
        saved.id,
        error,
      );
    }

    await this.requestRepo.update(saved.id, {
      status: ProvisioningStatus.QUEUED,
    });

    this.logger.log(`Request ${saved.id} queued for provisioning`);
    const result = await this.requestRepo.findOneByOrFail({ id: saved.id });
    this.updates$.next(result);
    return result;
  }

  async findOne(id: string): Promise<ProvisioningRequest | null> {
    return this.requestRepo.findOneBy({ id });
  }

  async findAll(): Promise<ProvisioningRequest[]> {
    return this.requestRepo.find({ order: { createdAt: 'DESC' } });
  }

  async executeProvisioning(requestId: string): Promise<void> {
    const request = await this.requestRepo.findOneByOrFail({ id: requestId });

    await this.requestRepo.update(requestId, {
      status: ProvisioningStatus.PROVISIONING,
    });
    await this.emitUpdate(requestId);

    try {
      const result = await this.gpuInstancesProvider.provision({
        gpuType: request.gpuType,
        count: request.count,
        environment: request.environment,
      });

      await this.requestRepo.update(requestId, {
        externalId: result.externalId,
      });

      // Poll for completion
      // TODO: Make polling parameters (max attempts, timeout) configurable per request
      // or based on GPU type, as different resources may have different provisioning times.
      await this.pollUntilReady(requestId, result.externalId);
    } catch (error) {
      // TODO: Implement partial failure handling - if provisioning multiple GPUs and some
      // succeed, decide whether to keep partial resources or clean up everything.
      const failureReason =
        error instanceof ProvisioningError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Unknown error';

      this.errorReporter.report(error, {
        operation: 'execute_provisioning',
        requestId,
        team: request.team,
        gpuType: request.gpuType,
        environment: request.environment,
      });

      await this.requestRepo.update(requestId, {
        status: ProvisioningStatus.FAILED,
        failureReason,
      });
      await this.emitUpdate(requestId);
    }
  }

  private async pollUntilReady(
    requestId: string,
    externalId: string,
    maxAttempts = 10,
  ): Promise<void> {
    // TODO: Implement exponential backoff instead of fixed 1s delay.
    // TODO: Make maxAttempts and timeout configurable.
    // Current 10 attempts × 1s = 10s max may be insufficient for real infrastructure.
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const status = await this.gpuInstancesProvider.getStatus(externalId);

      if (status.status === 'ready') {
        await this.requestRepo.update(requestId, {
          status: ProvisioningStatus.COMPLETED,
        });
        await this.emitUpdate(requestId);
        this.logger.log(`Request ${requestId} completed`);
        return;
      }

      if (status.status === 'failed') {
        // TODO: Add resource cleanup mechanism - deprovision any partially created resources
        // to avoid orphaned infrastructure.
        throw new GpuProviderError(requestId, externalId);
      }

      // TODO: Replace fixed delay with exponential backoff calculation
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    throw new ProvisioningTimeoutError(requestId, maxAttempts);
  }
}
