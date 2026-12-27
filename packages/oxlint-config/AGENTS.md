# @microeinhundert/oxlint-config: agent instructions

Adds to the root `AGENTS.md`. The user-facing description is the [`README.md`](README.md); this file is for writing and testing house rules.

Read before you act:

- **Adding a rule, or deciding where a helper goes**: [Adding a rule](docs/adding-a-rule.md), from the scaffold to the sweep and the document that names it.
- **When you write or test the code of a rule**: [Writing rules](docs/writing-rules.md) (options, node-type traps, the lint limits rule code meets, testing a message, an `effecttsgo` rule or stylesheet comments).
- **When a rule missed code it should have reported, or when you decide how many spellings a new rule follows**: [Accepted gaps](docs/accepted-gaps.md).
- **Running or changing `lint:rule`, `lint:fix` or `house-lint`**: [Scripts](docs/scripts.md), what each prints, how it exits and how long it takes.

`house/package-layout` finds the package from the file's own path (the nearest ancestor holding a `package.json`, read with `node:fs`, since a rule runs synchronously and Effect's `FileSystem` does not), never from the working directory: Oxlint runs from the repository root, a package or an editor and lints files of several packages in one run.

## Plugins, the guard and the shared overrides

- A plugin is assembled with `rulePlugin(namespace, table)` (`src/shared/lib/rule-plugin.ts`, exported by the `rule-kit` entry, `@microeinhundert/oxlint-config/rule-kit`) in this package and in any other plugin alike; `house/no-define-plugin` bans `definePlugin` elsewhere. The table maps a rule's name to `{ level, rule, note? }`; the result gives the Oxlint plugin (default-exported by the plugin module), the level of every rule by qualified name and the fragment a package adds to its configuration (`config(<the plugin module's specifier>)`, a `RulePlugin` for `withRulePlugins`).
- Every rule registers through `guardedRule` (`src/shared/lib/guarded-rule.ts`): the first crash in `create` or a visitor becomes one diagnostic on the file being linted (the cause, the cause it wraps, the first stack frame outside `node_modules`) and the rule does nothing for the rest of the process. Without it Oxlint prints the full stack for every linted file.
- `PRE_EFFECT_MODULE_RULES` (`src/app/pre-effect-module.ts`) turns off every rule that asks for a module, a service or an idiom of Effect in place of the language's own: a new rule of that kind joins it. A package's override says why those files may not import Effect.
- `COVERAGE` (`src/app/coverage-run.ts`, read by `HOUSE_COVERAGE` of `src/app/package-config.ts`, every package's `vite.config.ts` builds on) runs its `Config` read with `Effect.runSync`, since Vite loads a configuration outside any application runtime; it is the one module this package's configuration exempts from `house/no-detached-effect-run` for that. A package whose build starts its own effects exempts its `vite.config.ts` itself.
- `src/app/lint/LICENSE` and `src/features/spacing/lib/LICENSE` keep the MIT notices of the upstream code some rules and the spacing policy derive from; the root `vite.config.ts` leaves every `LICENSE` out of formatting.

## Development

Oxlint loads the package's modules before any subpath import resolves, so `src/` imports its neighbours relatively and the plugin is a default export. Vitest runs with `globals: true`, because `RuleTester` reports its cases through the global `describe` and `it`.
