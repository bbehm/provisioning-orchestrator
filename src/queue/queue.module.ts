import { Module } from '@nestjs/common';
import { ProvisioningProcessor } from './provisioning.processor.js';
import { ProvisioningModule } from '../provisioning/provisioning.module.js';

@Module({
  imports: [ProvisioningModule],
  providers: [ProvisioningProcessor],
})
export class QueueModule {}
