import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class AcknowledgeAlertDto {
  @ApiPropertyOptional({ example: 'Spare stock transfer planned for tomorrow.' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}
