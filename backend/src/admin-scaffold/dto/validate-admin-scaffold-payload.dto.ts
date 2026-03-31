import { IsIn, IsObject, IsOptional, IsString } from 'class-validator';

export class ValidateAdminScaffoldPayloadDto {
  @IsIn(['create', 'update'])
  operation!: 'create' | 'update';

  @IsObject()
  payload!: Record<string, unknown>;

  @IsOptional()
  @IsString()
  recordId?: string;
}
