export interface ProvisionResult {
  externalId: string;
  status: 'pending' | 'running' | 'ready' | 'failed';
}

export interface GpuInstancesProvider {
  provision(params: {
    gpuType: string;
    count: number;
    environment: string;
  }): Promise<ProvisionResult>;

  getStatus(externalId: string): Promise<ProvisionResult>;
}

export const GPU_INSTANCES_PROVIDER = 'GPU_INSTANCES_PROVIDER';
