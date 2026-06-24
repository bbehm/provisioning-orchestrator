import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum ProvisioningStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  PROVISIONING = 'provisioning',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('provisioning_requests')
export class ProvisioningRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  team!: string;

  @Column()
  environment!: string;

  @Column({ name: 'gpu_type' })
  gpuType!: string;

  @Column()
  count!: number;

  @Column({
    type: 'enum',
    enum: ProvisioningStatus,
    default: ProvisioningStatus.PENDING,
  })
  status!: ProvisioningStatus;

  @Column({ type: 'varchar', name: 'external_id', nullable: true })
  externalId!: string | null;

  @Column({ type: 'text', name: 'failure_reason', nullable: true })
  failureReason!: string | null;

  // TODO: Add idempotency key field with unique constraint to prevent duplicate requests.
  // TODO: Add field to track partial provisioning success (e.g., provisionedCount vs requested count).

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
