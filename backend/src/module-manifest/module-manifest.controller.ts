import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { ModuleManifestRegistry } from './module-manifest.registry';

@ApiTags('Platform')
@ApiBearerAuth('access-token')
@Controller('platform/module-manifests')
export class ModuleManifestController {
  constructor(private readonly registry: ModuleManifestRegistry) {}

  @Get()
  @RequirePermissions('platform.modules.read')
  list() {
    return {
      modules: this.registry.list(),
      validationIssues: this.registry.getValidationIssues(),
    };
  }

  @Get(':moduleKey')
  @RequirePermissions('platform.modules.read')
  get(@Param('moduleKey') moduleKey: string) {
    const manifest = this.registry.get(moduleKey);
    if (!manifest) {
      throw new NotFoundException(`Module manifest '${moduleKey}' not found`);
    }

    return manifest;
  }
}
