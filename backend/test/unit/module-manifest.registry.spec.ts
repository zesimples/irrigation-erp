import { ModuleManifestRegistry } from '../../src/module-manifest/module-manifest.registry';

describe('ModuleManifestRegistry', () => {
  it('loads manifests and exposes modules list', () => {
    const registry = new ModuleManifestRegistry();
    registry.onModuleInit();

    const modules = registry.list();
    expect(modules.length).toBeGreaterThan(5);
    expect(modules.some((entry) => entry.key === 'sales')).toBe(true);
    expect(registry.get('crm')?.displayName).toBe('CRM');
    expect(registry.getValidationIssues().some((issue) => issue.severity === 'error')).toBe(false);
  });
});
