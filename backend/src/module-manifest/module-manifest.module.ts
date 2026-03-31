import { Module } from '@nestjs/common';
import { ModuleManifestController } from './module-manifest.controller';
import { ModuleManifestRegistry } from './module-manifest.registry';

@Module({
  providers: [ModuleManifestRegistry],
  controllers: [ModuleManifestController],
  exports: [ModuleManifestRegistry],
})
export class ModuleManifestModule {}
