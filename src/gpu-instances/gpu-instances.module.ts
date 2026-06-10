import { Module } from '@nestjs/common';
import { MockGpuInstancesProvider } from './mock-gpu-instances.provider.js';
import { GPU_INSTANCES_PROVIDER } from './gpu-instances-provider.interface.js';

@Module({
  providers: [
    {
      provide: GPU_INSTANCES_PROVIDER,
      useClass: MockGpuInstancesProvider,
    },
  ],
  exports: [GPU_INSTANCES_PROVIDER],
})
export class GpuInstancesModule {}
