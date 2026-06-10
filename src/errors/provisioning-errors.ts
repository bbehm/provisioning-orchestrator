/**
 * Domain-specific error classes for provisioning operations.
 * These carry structured context so error reporters and logs
 * can surface actionable information.
 */

export class ProvisioningError extends Error {
  constructor(
    message: string,
    public readonly requestId: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'ProvisioningError';
  }
}

export class ProvisioningTimeoutError extends ProvisioningError {
  constructor(
    requestId: string,
    public readonly attempts: number,
  ) {
    super(
      `Provisioning timed out after ${attempts} polling attempts`,
      requestId,
    );
    this.name = 'ProvisioningTimeoutError';
  }
}

export class GpuProviderError extends ProvisioningError {
  constructor(
    requestId: string,
    public readonly externalId: string | null,
    cause?: unknown,
  ) {
    super('GPU provider returned a failure status', requestId, cause);
    this.name = 'GpuProviderError';
  }
}
