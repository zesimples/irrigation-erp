import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ConvertQuotationDto {
  @ApiPropertyOptional({ example: 'Customer accepted final pricing and timeline.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  conversionNote?: string;
}
