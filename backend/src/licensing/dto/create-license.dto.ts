import { IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateLicenseDto {
  @ApiProperty({ description: 'Customer.id' })
  @IsUUID()
  customerId!: string;

  @ApiProperty({ description: 'InstalledAsset.id' })
  @IsUUID()
  installedAssetId!: string;
}
