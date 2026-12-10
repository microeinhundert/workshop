# @microeinhundert/architecture-lint

The hexagonal-architecture Oxlint rule. A package declares its architecture (`Architecture` in `src/shared/model/architecture.ts`, documented field by field), and the rule rejects every import that breaks it.

## Adopting it

A package lints with its architecture by default-exporting `architecturePlugin('<name>', ARCHITECTURE)` from a module of its own, listing that module in `jsPlugins` and enabling `<name>/hexagonal-architecture`. The `#src/` subpath import must map to `src/`; relative imports and files outside the layers are not checked. The rule checks imports, exports, dynamic imports with a static specifier (a string or a template literal without expressions) and import types (`import('#src/app/main.ts').Main`), and reads each file's path relative to the nearest directory above it from which the architecture classifies it, so it checks the same files wherever the linter starts, an editor at the repository root included.

The plugin is assembled with `rulePlugin` of `@microeinhundert/oxlint-config`, so the rule is guarded: a crash is reported once, cause first, and not once per linted file.

## Development

Oxlint loads the rule's modules before any subpath import resolves, so `src/` imports its neighbours relatively. Vitest runs with `globals: true`, because `RuleTester` reports its cases through the global `describe` and `it`.
