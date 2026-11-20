# anti-slop provenance

The rules in this directory derive from [anti-slop](https://github.com/dmmulroy/anti-slop) (MIT). They are project-owned code: rewritten to the conventions in [CONVENTIONS.md](../../../CONVENTIONS.md) and formatted, linted and type-checked like the rest of the repository.

## Base

- Source: https://github.com/dmmulroy/anti-slop, commit `13909c9e07590f5a85d93c62712259fe14a883f7` (2026-10-13), plugin `src/` as bundled in `skills/install-anti-slop/assets/anti-slop/`.
- Pristine copy of the base: [`.agents/skills/install-anti-slop/assets/anti-slop/`](../../../.agents/skills/install-anti-slop/assets/anti-slop/), the vendored skill at the same commit (see [`.agents/VENDORED.md`](../../../.agents/VENDORED.md)). The upstream tests are `src/**/*.test.ts` at that commit.
- The readable-spacing engine derives from [ESLint Stylistic](https://github.com/eslint-stylistic/eslint-stylistic) `padding-line-between-statements`, commit `435c3ea0fd26a5fef9042c4b36b6e165fbbf8d08`, as adapted in anti-slop's `vendor/eslint-stylistic/`. Its MIT license is kept verbatim in [`spacing/LICENSE`](spacing/LICENSE); keep it with the derived code.
- Entry points: `index.ts` (plugin `anti-slop`) and `effect/index.ts` (plugin `anti-slop-effect`), registered in `vite.config.ts`. Tests: `tests/tooling/lint/anti-slop/`.

## Deviations from the base

Every rule keeps its upstream name, options, message ids, messages, report locations and fixes. Diagnostics and fixes were verified identical to the base (see Verification).

- Style: arrow functions with block bodies, guard clauses, the lint-enforced size limits, JSDoc on every function and constant, Effect modules (`Option`, `Array`, `HashSet`, `HashMap`, `Predicate`, `String`) instead of `null` returns, `typeof` checks and native collections. Rules use `create` instead of `createOnce`, the entry points use `definePlugin`, and rule constants drop the `Rule` suffix (`noArrayFilterMapRule` → `noArrayFilterMap`; the constant of `no-shape-in-symbol-names` stays `noForbiddenTermInSymbolNames`, since the rule rejects its own rule name as a symbol name).
- Imports use `vite-plus/lint/plugins` instead of `@oxlint/plugins`, so the plugin API always matches the Oxlint bundled with Vite+.
- Upstream modules are split so that each local file holds one concern. Mapping from upstream files to local modules:

  | Upstream                                       | Local                                                                                                                                                                                                           |
  | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `rules/*.ts`, `effect/rules/*.ts`              | same paths (helpers extracted as below)                                                                                                                                                                         |
  | `shared/array-method.ts`                       | `shared/array-method.ts`, `shared/member-name.ts`, `shared/variable-bindings.ts`                                                                                                                                |
  | `shared/reflect-method.ts`, `shared/scope.ts`  | same paths                                                                                                                                                                                                      |
  | `shared/function-parameters.ts`                | `shared/function-parameters.ts`, `shared/function-signatures.ts` (visitor shared by the parameter and return rules)                                                                                             |
  | `shared/type-alias-resolution.ts`              | `shared/type-alias-resolution.ts`, `shared/type-bindings.ts`, `shared/child-nodes.ts`                                                                                                                           |
  | `shared/lexical-type-parameters.ts`            | `shared/lexical-type-parameters.ts` (exports `bindsTypeParameter`)                                                                                                                                              |
  | `shared/dictionary-types.ts`                   | `shared/type-environment.ts`, `shared/type-references.ts`, `shared/alias-expansion.ts`, `shared/unsafe-dictionary.ts`, `shared/widening-target.ts`, `shared/expression-evidence.ts`, `shared/typed-wrappers.ts` |
  | helpers inside `rules/no-known-value-widening` | `shared/value-evidence.ts`, `shared/local-definitions.ts`, `shared/node-ancestors.ts`                                                                                                                           |
  | helpers inside `rules/no-widen-then-assert`    | `shared/broad-types.ts`, `shared/type-syntax.ts`; assertion and parenthesis helpers of several rules in `shared/type-assertions.ts`, `shared/parentheses.ts`                                                    |
  | `vendor/eslint-stylistic/*`                    | `spacing/` (`spacing-policy.ts`, `statement-kinds.ts`, `module-statements.ts`, `statement-lists.ts`, `blank-lines.ts`) and `rules/require-readable-spacing.ts`                                                  |

- The spacing engine is reduced to what `require-readable-spacing` uses. The policy is an ordered array of typed statement predicates; the two esquery selectors became equivalent predicates. Dropped: the configurable `never` mode with its removal fix and `unexpectedBlankLine` message, the JSON option schema, string statement-type names, `createPaddingLineRule` and its custom statement-type registry, and every statement type the policy does not reference (CommonJS, directive, enum, case/default/break and similar). Upstream's "vendored padding removal" test exercised only the dropped `never` mode and is not ported.
- Unused upstream exports are removed (`isPopulatedObjectExpression`, the `aliases` list of the type-alias environment).

## Verification

- `tests/tooling/lint/anti-slop/` (mirroring `rules/` and `effect/rules/`) port every upstream rule test (Oxlint `RuleTester` through `vite-plus/lint/plugins-dev`, run by `vp test`), including the CLI test for `require-readable-spacing`. The suites passed against the base before the rewrite and pass unchanged after it.
- Differential check at the rewrite: the base plugin and the rewrite ran with every rule enabled, once with default options and once with `allowInTypeGuards` and custom `markers`, over this repository's sources, the base plugin's own sources, the upstream test files and every test case as a file (711 files). The 1,473 and 1,455 diagnostics (file, span, rule, message) were identical, and `--fix` produced byte-identical trees.

## Updating from upstream

Follow the update procedure of the [`install-anti-slop`](../../../.agents/skills/install-anti-slop/references/update.md) skill as a three-way merge with a known base:

1. Base: the commit above (pristine in the skill's `assets/anti-slop/`, or `gh api repos/dmmulroy/anti-slop/contents/<path>?ref=<commit>`). Incoming: the new upstream commit, staged outside the repository; refresh the vendored skill itself as recorded in `.agents/VENDORED.md`.
2. Diff base → incoming per file, rules and tests included. The local code is a rewrite, so a textual merge does not apply: map each changed upstream file through the table above and port each change semantically into the local modules, in project style. Treat new upstream rules as new files plus registrations in `index.ts` or `effect/index.ts` and `vite.config.ts`; ask before enabling or removing rules.
3. Port new or changed upstream tests to `tests/tooling/lint/anti-slop/` and run them. For broad changes, repeat the differential check: run the incoming upstream plugin and the updated local plugin on the same corpus and compare diagnostics and `--fix` output.
4. Run `npm run check`, then update the base commit and the deviations in this file. For a partial update, keep the base commit and list the adopted and pending upstream changes here.
