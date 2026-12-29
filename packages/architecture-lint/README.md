# @microeinhundert/architecture-lint

This package is an Oxlint rule for a hexagonal architecture, `<name>/hexagonal-architecture`. You declare the layers of a package, the roles that its paths imply, and what each role may import. The rule reports every import that breaks them. The package is private.

## Usage

1. Write an `Architecture` (`@microeinhundert/architecture-lint/architecture`). Its type documents each field.
2. In a module of its own, call `architectureRulePlugin('<name>', ARCHITECTURE)` (`@microeinhundert/architecture-lint/plugin`). Export its `plugin` as the default export.
3. In the lint configuration, add its `config('<that module>')` with `withRulePlugins` of `@microeinhundert/oxlint-config/rule-plugins`. This lists the module in `jsPlugins` and enables the rule as an error.

The rule checks:

- imports and exports;
- dynamic imports with a static specifier (a string, or a template literal without expressions);
- import types (`import('#src/app/main.ts').Main`).

The rule classifies a file by its path below the nearest folder that the architecture knows. Thus it checks the same files from every start folder, also in an editor that starts at the repository root. If the rule crashes, it reports the crash once, not once for each file.

## Limits

- The `#src/` subpath import must map to `src/`.
- The rule does not check relative imports and files outside the layers.

## Development

Contributors read [`AGENTS.md`](AGENTS.md).
