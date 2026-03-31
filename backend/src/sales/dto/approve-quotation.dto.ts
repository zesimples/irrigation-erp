import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ApproveQuotationDto {
  @ApiPropertyOptional({ example: 'Approved after technical review and margin check.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  approvalNote?: string;
}
