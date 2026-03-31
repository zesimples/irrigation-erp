import { ActivityType } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateActivityDto {
  @IsString()
  @MaxLength(60)
  entityType!: string;

  @IsString()
  @MaxLength(80)
  entityId!: string;

  @IsString()
  @MaxLength(180)
  summary!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  details?: string;

  @IsOptional()
  @IsEnum(ActivityType)
  activityType?: ActivityType;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}
