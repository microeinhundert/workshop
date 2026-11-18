# anti-slop provenance

- Source: https://github.com/dmmulroy/anti-slop
- Commit: `13909c9e07590f5a85d93c62712259fe14a883f7` (2026-10-13), copied from `skills/install-anti-slop/assets/anti-slop/`.
- Installed paths: `tooling/lint/anti-slop/index.ts` (generic rules) and `tooling/lint/anti-slop/effect/index.ts` (Effect rules), registered in `vite.config.ts`.

## Intentional deviations

- Imports use `vite-plus/lint/plugins` instead of `@oxlint/plugins`, so the plugin API always matches the Oxlint bundled with Vite+.
- The vendored sources keep upstream formatting and are excluded from this project's format and lint checks.
