import { IsArray } from 'class-validator';

export class ValidateOfficeDatasetDto {
  @IsArray()
  rows!: unknown[];
}
