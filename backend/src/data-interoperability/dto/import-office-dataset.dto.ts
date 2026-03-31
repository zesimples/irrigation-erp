import { IsArray, IsBoolean, IsOptional } from 'class-validator';

export class ImportOfficeDatasetDto {
  @IsArray()
  rows!: unknown[];

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}
