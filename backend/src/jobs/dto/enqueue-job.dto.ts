import { IsDateString, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class EnqueueJobDto {
  @IsString()
  @MaxLength(80)
  type!: string;

  payload!: unknown;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxAttempts?: number;

  @IsOptional()
  @IsDateString()
  availableAt?: string;
}
