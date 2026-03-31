import { Module } from '@nestjs/common';
import { ModuleManifestModule } from '../module-manifest/module-manifest.module';
import { UpgradesController } from './upgrades.controller';
import { UpgradesService } from './upgrades.service';

@Module({
  imports: [ModuleManifestModule],
  providers: [UpgradesService],
  controllers: [UpgradesController],
})
export class UpgradesModule {}
