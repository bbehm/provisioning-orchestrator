import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { ProvisioningController } from './provisioning.controller.js';
import { ProvisioningService } from './provisioning.service.js';
import { ProvisioningRequest } from './entities/provisioning-request.entity.js';
import { GpuInstancesModule } from '../gpu-instances/gpu-instances.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([ProvisioningRequest]),
    BullModule.registerQueue({ name: 'provisioning' }),
    GpuInstancesModule,
  ],
  controllers: [ProvisioningController],
  providers: [ProvisioningService],
  exports: [ProvisioningService],
})
export class ProvisioningModule {}
