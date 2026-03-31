import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { WorkOrderCloseReportPayloadDto } from '../../field-service/dto/work-order-close-report.dto';

export class CompleteInstallationDto {
  @ApiPropertyOptional({ example: 'Installation checklist completed successfully.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiPropertyOptional({
    description: 'Optional effective installation date. Defaults to now.',
  })
  @IsOptional()
  @IsDateString()
  installedAt?: string;

  @ApiPropertyOptional({ type: WorkOrderCloseReportPayloadDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => WorkOrderCloseReportPayloadDto)
  closeReport?: WorkOrderCloseReportPayloadDto;
}
