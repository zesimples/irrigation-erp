import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class ProposalLineItemDto {
  @ApiPropertyOptional({ description: 'Product.id — leave empty for free-text lines' })
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiProperty()
  @IsString()
  descriptionSnapshot!: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  @Min(1)
  quantity!: number;

  @ApiProperty({ description: 'Override unit price; if omitted and productId given, pulled from selling_price', type: Number })
  @IsOptional()
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @ApiProperty({ description: 'Tax rate (%)', type: Number })
  @IsNumber()
  @Min(0)
  taxRate!: number;

  @ApiPropertyOptional({ type: Number, default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discountPct?: number;
}

export class CreateProposalDto {
  @ApiPropertyOptional({ description: 'Linked intervention ID (null for standalone proposals)' })
  @IsOptional()
  @IsUUID()
  interventionId?: string;

  @ApiProperty({ description: 'Customer.id' })
  @IsUUID()
  customerId!: string;

  @ApiPropertyOptional({ default: 'EUR' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ type: [ProposalLineItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProposalLineItemDto)
  lineItems!: ProposalLineItemDto[];
}

export class ApplyBundleDto {
  @ApiProperty({ description: 'QuoteBundleTemplate.id to apply' })
  @IsUUID()
  bundleId!: string;

  @ApiPropertyOptional({ description: 'Override currency from bundle template' })
  @IsOptional()
  @IsString()
  currency?: string;
}

export class UpdateProposalStatusDto {
  @ApiProperty({ enum: ['SENT', 'ACCEPTED', 'REJECTED'] })
  @IsString()
  status!: 'SENT' | 'ACCEPTED' | 'REJECTED';
}
