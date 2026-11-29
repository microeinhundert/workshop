# @studio/oxlint-config

The Studio's Oxlint configuration: the house rules (the `studio` Oxlint plugin) and the shared preset that every TypeScript package of the workspace lints with. The Site extends the preset in `apps/site/tooling/lint/oxlint.ts` (`SITE_LINT`); the browser tests package (`apps/browser-tests/vite.config.ts`) and the packages `@studio/ui`, `@studio/test-kit`, `@studio/vite-plugins`, `@studio/sites-vite-plugin` and `@studio/architecture-lint` in their `vite.config.ts`; the package lints itself with it too. The plugin (`apps/plugin/`, validated by its own script) and `@studio/typescript-config` hold no TypeScript and do not use it. The package carries the Turborepo tag `config`.

## Exports

| Export                                      | Module                                    | What it is                                                                                                                                                                                                                                              |
| ------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@studio/oxlint-config/plugin`              | `src/app/studio-plugin.ts`                | The `studio` Oxlint plugin, which registers every rule of `src/app/lint/`.                                                                                                                                                                              |
| `@studio/oxlint-config/preset`              | `src/app/studio-lint.ts`                  | `STUDIO_LINT`: every stable Oxlint category (all but `nursery`) as an error, Effect's strict preset, the Perfectionist sorting rules, the house rules and the Effect replacements, with the exemptions every package shares.                            |
| `@studio/oxlint-config/effect-replacements` | `src/shared/model/effect-replacements.ts` | `RESTRICTED_GLOBALS`, `RESTRICTED_PROPERTIES` and `EFFECT_REPLACEMENT_RULES`: the built-ins, Web APIs and Node.js modules each Effect module replaces, with the replacement in the message, and the Web Storage globals, read only inside `Effect.try`. |
| `@studio/oxlint-config/rule-tester`         | `src/shared/lib/rule-tester.ts`           | `ruleTester` (cases parsed as TypeScript modules) and `scriptRuleTester` (cases parsed as JavaScript), Oxlint's `RuleTester` for the rule suites.                                                                                                       |

`src/app/house-rules.ts` enables every house rule as an error (`HOUSE_RULES`) and lists the generic exemptions, each with its reason (`HOUSE_RULE_EXEMPTIONS`: `scripts/**`, `tooling/**`, `vite.config.ts`, and `tests/**`, which `@studio/test-kit` also applies to its `src/`). `src/shared/model/file-exemptions.ts` lists how the preset adjusts stock rules for particular files (`FILE_EXEMPTIONS`: scripts and tooling, test suites and their imports, ambient `*.d.ts` declarations). A package's own exemptions live in its own configuration, for the Site in `SITE_EXEMPTIONS` of `apps/site/tooling/lint/oxlint.ts`.

`studio/package-layout` keeps every TypeScript package in the same folders: a linted TypeScript file must sit under `src/` (source, test support included), `tests/` (tests mirroring `src/`, `scripts/` and `tooling/`), `scripts/` (commands that `package.json` scripts run, and their helpers) or `tooling/` (modules the package's own configuration files import), or be a `*.config.ts` file at the package root. It reports once per file, on `Program`. It finds the package from the file's own path (the nearest ancestor directory holding a `package.json`, read with `node:fs`; `vite.config.ts` of this package allows `node:fs` and `node:path` for the rule alone, since a rule runs synchronously and Effect's `FileSystem` does not), never from the working directory, because Oxlint runs from the repository root, a package or an editor and lints files of several packages in one run. A file with no `package.json` above it is not checked.

## Layout

- `src/app/lint/`: one house rule per file.
- `src/shared/`: the AST and type helpers the rules share. `effect-helper-names.ts` is generated: the tables `studio/prefer-pipe` and `studio/no-immediate-data-last-call` read (which Effect helpers are duals, with how many arguments make a call data-first, and which are unary `pipe` steps), written by `scripts/generate-effect-helpers.ts` from the syntax trees of the installed `effect/src` and the sources of the other Effect packages the workspace imports (`HELPER_PACKAGES` of `effect-packages.ts`: `@effect/platform-node`, `@effect/ui`, `@effect/ai-anthropic`; `effect-signatures.ts` and the modules it uses read them with `oxc-parser`).
- `scripts/`: `generate-effect-helpers.ts`.
- `src/features/spacing/lib/`: the blank-line policy of `studio/require-readable-spacing`.
- `tests/app/lint/`: one `RuleTester` suite per rule (`<rule>.test.ts`); `require-readable-spacing.cli.test.ts` also runs the rule through the Oxlint CLI.

## Adding a rule

1. Write the rule in `src/app/lint/<rule-name>.ts`.
2. Register it in `src/app/studio-plugin.ts`.
3. Enable it as an error in `HOUSE_RULES` of `src/app/house-rules.ts`; exempt files where it legitimately does not apply, with the reason, in `HOUSE_RULE_EXEMPTIONS` or in the configuration of the package the files belong to.
4. Test it in `tests/app/lint/<rule-name>.test.ts` with `ruleTester` (or `scriptRuleTester` for cases parsed as JavaScript) from `#src/shared/lib/rule-tester.ts`.
5. Fix what it reports across the workspace in the same change.

## Licenses

`src/app/lint/LICENSE` and `src/features/spacing/lib/LICENSE` keep the MIT notices of the upstream code some rules and the spacing policy derive from. The root `vite.config.ts` leaves every `LICENSE` file out of formatting (`**/LICENSE`).

## Development

The package follows the code rules of `apps/site/CONVENTIONS.md` and lints itself with its own preset: `vite.config.ts` extends `STUDIO_LINT` with `TOOLING_EXEMPTIONS` for `src/**`. Every module there is lint tooling, which Oxlint loads before any subpath import resolves, so the modules import their neighbours relatively (`eslint/no-restricted-imports` off), the plugin is a default export (`import/no-default-export` off), and the rules that assume an application runtime (`studio/no-detached-effect-run`, `studio/no-effect-promise`, `studio/no-encoded-failure-cause`) and `eslint/no-console` are off. Tests import the package's modules through `#src/*`. Vitest runs with `globals: true`, because `RuleTester` reports its cases through the global `describe` and `it`. Tests mirror `src/` in `tests/`, which the Site's `tests/tooling/test-layout.test.ts` checks.

```sh
npm run fmt          # format
npm run fmt:check    # format check
npm run lint         # house rules, the Effect language service and the type check
npm run typecheck    # the Effect-patched tsc on every tsconfig*.json project
npm test             # every suite
npm run generate:effect-helpers   # rewrite the Effect helper tables after Effect is updated
```
