import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class WorkOrderChecklistItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  key?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  label?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  done?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(400)
  note?: string;
}

export class WorkOrderPartUsedDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  productLabel?: string;

  @ApiPropertyOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  unit?: string;
}

export class WorkOrderPhotoHookDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  localRef?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  caption?: string;
}

export class WorkOrderSignatureHookDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  signerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  signerRole?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  signedAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  integrationHookId?: string;
}

export class WorkOrderCloseReportPayloadDto {
  @ApiPropertyOptional({ type: [WorkOrderChecklistItemDto] })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => WorkOrderChecklistItemDto)
  checklist?: WorkOrderChecklistItemDto[];

  @ApiPropertyOptional({ type: [WorkOrderPartUsedDto] })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => WorkOrderPartUsedDto)
  partsUsed?: WorkOrderPartUsedDto[];

  @ApiPropertyOptional({ type: [WorkOrderPhotoHookDto] })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => WorkOrderPhotoHookDto)
  photos?: WorkOrderPhotoHookDto[];

  @ApiPropertyOptional({ type: WorkOrderSignatureHookDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => WorkOrderSignatureHookDto)
  signature?: WorkOrderSignatureHookDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  offlineQueuedAt?: string;

  @ApiPropertyOptional({ description: 'Client source identifier (mobile-web-v1, android-beta, etc.)' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  submittedFrom?: string;
}
