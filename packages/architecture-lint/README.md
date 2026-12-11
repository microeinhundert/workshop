# @microeinhundert/architecture-lint

The hexagonal-architecture Oxlint rule, `<name>/hexagonal-architecture`. A package declares its layers, the roles its paths imply and what each role may import, and the rule rejects every import that breaks them. It is private.

## Usage

A package default-exports `architecturePlugin('<name>', ARCHITECTURE)` (`@microeinhundert/architecture-lint/plugin`) from a module of its own, lists that module in `jsPlugins` of its lint configuration and enables `<name>/hexagonal-architecture`. `ARCHITECTURE` is an `Architecture` (`@microeinhundert/architecture-lint/architecture`), documented field by field in its type.

The rule checks imports, exports, dynamic imports with a static specifier (a string, or a template literal without expressions) and import types (`import('#src/app/main.ts').Main`). It reads each file's path relative to the nearest directory above it from which the architecture classifies it, so it checks the same files wherever the linter starts, an editor at the repository root included. A crash of the rule is reported once, cause first, not once per linted file.

## Limits

The `#src/` subpath import must map to `src/`. Relative imports and files outside the layers are not checked.

## Development

[`AGENTS.md`](AGENTS.md).
