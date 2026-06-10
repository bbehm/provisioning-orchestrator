import { Injectable, Logger } from '@nestjs/common';
import {
  GpuInstancesProvider,
  ProvisionResult,
} from './gpu-instances-provider.interface.js';
import { randomUUID } from 'crypto';

@Injectable()
export class MockGpuInstancesProvider implements GpuInstancesProvider {
  private readonly logger = new Logger(MockGpuInstancesProvider.name);
  private readonly resources = new Map<string, ProvisionResult>();

  async provision(params: {
    gpuType: string;
    count: number;
    environment: string;
  }): Promise<ProvisionResult> {
    const externalId = `gpu-instances-${randomUUID()}`;
    this.logger.log(
      `[Mock] Provisioning ${params.count}x ${params.gpuType} in ${params.environment} → ${externalId}`,
    );

    const result: ProvisionResult = { externalId, status: 'pending' };
    this.resources.set(externalId, result);

    return await Promise.resolve(result);
  }

  async getStatus(externalId: string): Promise<ProvisionResult> {
    const resource = this.resources.get(externalId);
    if (!resource) {
      return { externalId, status: 'failed' };
    }

    // Simulate progression: pending → running → ready
    if (resource.status === 'pending') {
      resource.status = 'running';
    } else if (resource.status === 'running') {
      resource.status = 'ready';
    }

    this.logger.log(`[Mock] Status for ${externalId}: ${resource.status}`);
    return await Promise.resolve({ ...resource });
  }
}
