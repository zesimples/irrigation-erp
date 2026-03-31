import { Module } from '@nestjs/common';
import { EquipmentProviderRegistry } from './equipment-provider.registry';
import { MockEquipmentProviderService } from './mock-equipment-provider.service';
import { ProviderHttpClientService } from './provider-http-client.service';
import { RealEquipmentProviderService } from './real-equipment-provider.service';

@Module({
  providers: [
    ProviderHttpClientService,
    MockEquipmentProviderService,
    RealEquipmentProviderService,
    EquipmentProviderRegistry,
  ],
  exports: [EquipmentProviderRegistry],
})
export class EquipmentProviderModule {}
