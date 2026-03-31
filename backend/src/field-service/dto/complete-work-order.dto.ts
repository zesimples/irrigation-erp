import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { WorkOrderCloseReportPayloadDto } from './work-order-close-report.dto';

export class CompleteWorkOrderDto {
  @ApiPropertyOptional({ example: 'Performed nozzle cleaning and pressure recalibration.' })
  @IsOptional()
  @IsString()
  @MaxLength(600)
  completionNotes?: string;

  @ApiPropertyOptional({ type: WorkOrderCloseReportPayloadDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => WorkOrderCloseReportPayloadDto)
  closeReport?: WorkOrderCloseReportPayloadDto;
}
