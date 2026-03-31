import { DomainFilterScope } from '@prisma/client';
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateDomainFilterDto {
  @IsString()
  @MaxLength(40)
  moduleKey!: string;

  @IsString()
  @MaxLength(60)
  entityType!: string;

  @IsString()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string;

  @IsOptional()
  @IsEnum(DomainFilterScope)
  scope?: DomainFilterScope;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  definition!: unknown;
}
