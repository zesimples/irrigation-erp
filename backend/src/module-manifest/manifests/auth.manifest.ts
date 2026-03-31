import { ModuleManifest } from '../module-manifest.types';

export const authManifest: ModuleManifest = {
  key: 'auth',
  displayName: 'Authentication & Access',
  version: '1.0.0',
  owner: 'Security Team',
  dependencies: ['common', 'audit'],
  permissions: ['platform.modules.read'],
  routes: [
    { method: 'POST', path: '/auth/login', description: 'User login' },
    { method: 'POST', path: '/auth/refresh', description: 'Refresh tokens' },
    { method: 'POST', path: '/auth/logout', description: 'Logout' },
  ],
  seedRoutines: ['prisma/seed.ts#seedRolesPermissionsUsers'],
  migrationNotes: ['Role and permission records are mandatory before API usage.'],
};
