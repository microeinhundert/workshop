# @microeinhundert/architecture-lint

The hexagonal-architecture Oxlint rule, `<name>/hexagonal-architecture`. A package declares its layers, the roles its paths imply and what each role may import, and the rule rejects every import that breaks them. It is private.

## Usage

A package builds `architectureRulePlugin('<name>', ARCHITECTURE)` (`@microeinhundert/architecture-lint/plugin`) in a module of its own, default-exports its `plugin` there and adds its `config('<that module>')` to its lint configuration with `withRulePlugins` of `@microeinhundert/oxlint-config/rule-plugins`, which lists the module in `jsPlugins` and enables `<name>/hexagonal-architecture` as an error. `architecturePlugin('<name>', ARCHITECTURE)` is the plugin alone, for a configuration that names the module and the rule itself. `ARCHITECTURE` is an `Architecture` (`@microeinhundert/architecture-lint/architecture`), documented field by field in its type.

The rule checks imports, exports, dynamic imports with a static specifier (a string, or a template literal without expressions) and import types (`import('#src/app/main.ts').Main`). It reads each file's path relative to the nearest directory above it from which the architecture classifies it, so it checks the same files wherever the linter starts, an editor at the repository root included. A crash of the rule is reported once, cause first, not once per linted file.

## Limits

The `#src/` subpath import must map to `src/`. Relative imports and files outside the layers are not checked.

## Development

[`AGENTS.md`](AGENTS.md).
