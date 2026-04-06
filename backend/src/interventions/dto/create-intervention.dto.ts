import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InterventionType } from '@prisma/client';

export class CreateInterventionDto {
  @ApiProperty({ description: 'InstalledAsset.id' })
  @IsUUID()
  installedAssetId!: string;

  @ApiPropertyOptional({ description: 'Originating work order (optional)' })
  @IsOptional()
  @IsUUID()
  workOrderId?: string;

  @ApiProperty({ enum: InterventionType })
  @IsEnum(InterventionType)
  type!: InterventionType;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  description!: string;

  @ApiPropertyOptional({ description: 'Required when type = ACCIDENT' })
  @ValidateIf((o: CreateInterventionDto) => o.type === InterventionType.ACCIDENT)
  @IsString()
  @MinLength(1)
  damageDescription?: string;

  @ApiPropertyOptional({
    description: 'File/photo references — required when type = ACCIDENT',
    type: [String],
  })
  @ValidateIf((o: CreateInterventionDto) => o.type === InterventionType.ACCIDENT)
  @IsArray()
  @IsString({ each: true })
  attachments?: string[];

  @ApiPropertyOptional({ description: 'Technician user ID (defaults to current user)' })
  @IsOptional()
  @IsUUID()
  technicianId?: string;
}
