# @studio/architecture-lint

The hexagonal-architecture Oxlint rule. A package declares its architecture (`Architecture` in `src/shared/model/architecture.ts`, documented field by field), and the rule rejects every import that breaks it.

## Adopting it

A package lints with its architecture by default-exporting `architecturePlugin('<name>', ARCHITECTURE)` from a module of its own, listing that module in `jsPlugins` and enabling `<name>/hexagonal-architecture`. The `#src/` subpath import must map to `src/`; relative imports and files outside the layers are not checked.

## Development

Oxlint loads the rule's modules before any subpath import resolves, so `src/` imports its neighbours relatively. Vitest runs with `globals: true`, because `RuleTester` reports its cases through the global `describe` and `it`.
