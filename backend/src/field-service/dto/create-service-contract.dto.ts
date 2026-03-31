import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ServiceContractStatus } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateServiceContractDto {
  @ApiProperty()
  contractNumber!: string;

  @ApiProperty()
  @IsUUID()
  customerId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  siteId?: string;

  @ApiProperty()
  @IsDateString()
  startDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ enum: ServiceContractStatus, default: ServiceContractStatus.ACTIVE })
  @IsOptional()
  @IsEnum(ServiceContractStatus)
  status?: ServiceContractStatus;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  includedVisits?: number;
}
