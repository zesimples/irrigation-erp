import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MockEquipmentProviderService } from './mock-equipment-provider.service';
import { RealEquipmentProviderService } from './real-equipment-provider.service';
import { EquipmentProviderAdapter } from './equipment-provider.types';

@Injectable()
export class EquipmentProviderRegistry {
  private readonly providers: Map<string, EquipmentProviderAdapter>;
  private readonly activeProviderKey: string;

  constructor(
    configService: ConfigService,
    mockProvider: MockEquipmentProviderService,
    realProvider: RealEquipmentProviderService,
  ) {
    this.providers = new Map<string, EquipmentProviderAdapter>([
      [mockProvider.key, mockProvider],
      [realProvider.key, realProvider],
    ]);

    this.activeProviderKey = configService.get<string>('EQUIPMENT_PROVIDER_ACTIVE', mockProvider.key);
  }

  get(providerKey = this.activeProviderKey): EquipmentProviderAdapter {
    const provider = this.providers.get(providerKey);
    if (!provider) {
      throw new NotFoundException(`Equipment provider '${providerKey}' is not registered`);
    }

    return provider;
  }

  getActiveProviderKey() {
    return this.activeProviderKey;
  }

  getActiveProvider() {
    return this.get(this.activeProviderKey);
  }

  list() {
    return Array.from(this.providers.values()).map((provider) => ({
      key: provider.key,
      kind: provider.kind,
      adapterClass: provider.constructor.name,
      active: provider.key === this.activeProviderKey,
    }));
  }
}
