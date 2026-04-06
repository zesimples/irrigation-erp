import { IsDateString, IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class PauseScheduleDto {
  @ApiPropertyOptional({ description: 'Reason for pausing the billing schedule' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class CancelScheduleDto {
  @ApiPropertyOptional({ description: 'Reason for cancelling the billing schedule' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class ResumeScheduleDto {
  @ApiPropertyOptional({ description: 'New next due date after resumption (ISO 8601)' })
  @IsOptional()
  @IsDateString()
  nextDueDate?: string;
}
