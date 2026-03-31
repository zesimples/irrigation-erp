import { Injectable, OnModuleInit } from '@nestjs/common';
import {
  ModuleManifest,
  ModuleManifestValidationIssue,
} from './module-manifest.types';
import { MODULE_MANIFESTS } from './module-manifests';

@Injectable()
export class ModuleManifestRegistry implements OnModuleInit {
  private manifests = new Map<string, ModuleManifest>();
  private validationIssues: ModuleManifestValidationIssue[] = [];

  onModuleInit() {
    this.manifests = new Map(MODULE_MANIFESTS.map((manifest) => [manifest.key, manifest]));
    this.validationIssues = this.validate(MODULE_MANIFESTS);

    const hasErrors = this.validationIssues.some((issue) => issue.severity === 'error');
    if (hasErrors) {
      const formatted = this.validationIssues
        .map((issue) => `${issue.severity.toUpperCase()}: ${issue.message}`)
        .join('; ');
      throw new Error(`Module manifest validation failed: ${formatted}`);
    }
  }

  list(): ModuleManifest[] {
    return Array.from(this.manifests.values()).sort((a, b) =>
      a.key.localeCompare(b.key),
    );
  }

  get(moduleKey: string): ModuleManifest | null {
    return this.manifests.get(moduleKey) ?? null;
  }

  getValidationIssues(): ModuleManifestValidationIssue[] {
    return this.validationIssues;
  }

  private validate(manifests: ModuleManifest[]): ModuleManifestValidationIssue[] {
    const issues: ModuleManifestValidationIssue[] = [];
    const keySet = new Set<string>();
    const routeSet = new Set<string>();

    for (const manifest of manifests) {
      if (keySet.has(manifest.key)) {
        issues.push({
          severity: 'error',
          moduleKey: manifest.key,
          message: `Duplicate manifest key: ${manifest.key}`,
        });
      }
      keySet.add(manifest.key);

      if (manifest.version.trim().length === 0) {
        issues.push({
          severity: 'error',
          moduleKey: manifest.key,
          message: 'Version must be non-empty',
        });
      }

      for (const route of manifest.routes) {
        const routeSignature = `${route.method} ${route.path}`;
        if (routeSet.has(routeSignature)) {
          issues.push({
            severity: 'warning',
            moduleKey: manifest.key,
            message: `Route overlap detected for ${routeSignature}`,
          });
        }
        routeSet.add(routeSignature);
      }

      for (const dependency of manifest.dependencies) {
        if (!manifests.some((candidate) => candidate.key === dependency)) {
          issues.push({
            severity: 'error',
            moduleKey: manifest.key,
            message: `Unknown dependency '${dependency}'`,
          });
        }
      }
    }

    return issues;
  }
}
