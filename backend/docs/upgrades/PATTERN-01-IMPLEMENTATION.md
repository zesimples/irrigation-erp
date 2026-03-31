# Pattern 01 — Module Manifest Contract

## Implemented
- `src/module-manifest/*` with typed manifest model, registry, validation, and API controller.
- Per-module manifests under `src/module-manifest/manifests/*.manifest.ts`.
- Registry endpoint:
  - `GET /platform/module-manifests`
  - `GET /platform/module-manifests/:moduleKey`
- Validation checks:
  - Duplicate module keys
  - Unknown dependencies
  - Route overlap warnings

## Permissions
- `platform.modules.read`

## Notes
- Manifest loader executes on module init and blocks startup on validation errors.
- Manifests include dependency metadata, permissions, routes, seed routines, and migration notes.
