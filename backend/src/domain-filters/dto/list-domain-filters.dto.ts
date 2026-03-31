import { DomainFilterScope } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class ListDomainFiltersDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  moduleKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  entityType?: string;

  @IsOptional()
  @IsEnum(DomainFilterScope)
  scope?: DomainFilterScope;
}
