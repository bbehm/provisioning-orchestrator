import { IsIn, IsInt, IsString, Max, Min } from 'class-validator';

export class CreateProvisioningRequestDto {
  @IsString()
  team!: string;

  @IsIn(['staging', 'production'])
  environment!: string;

  @IsIn(['A100', 'H100', 'V100'])
  gpuType!: string;

  @IsInt()
  @Min(1)
  @Max(8)
  count!: number;
}
