# @microeinhundert/oxlint-config

The house Oxlint configuration: the house rules (the `house` Oxlint plugin) and the shared preset (`HOUSE_LINT`) that every TypeScript package of the workspace lints with.

`house/package-layout` finds the package from the file's own path (the nearest ancestor directory holding a `package.json`, read with `node:fs`, since a rule runs synchronously and Effect's `FileSystem` does not), never from the working directory, because Oxlint runs from the repository root, a package or an editor and lints files of several packages in one run.

## Adding a rule

1. Write the rule in `src/app/lint/<rule-name>.ts`.
2. Register it in the module of its area in `src/app/lint/registry/` (`effect-rules.ts`, `project-rules.ts`, `style-rules.ts`, `tests-rules.ts`, `types-rules.ts` or `ui-rules.ts`), which `src/app/house-plugin.ts` merges; a new area is a new module there and one spread in the plugin.
3. Enable it as an error in `HOUSE_RULES` of `src/app/house-rules.ts`, or, for a rule that checks only source or only tests, in the override of `HOUSE_RULE_EXEMPTIONS` that covers those files (`src/**` or `tests/**`), where it does not run on the others; exempt files where it legitimately does not apply, with the reason, in `HOUSE_RULE_EXEMPTIONS` or in the configuration of the package the files belong to.
4. Test it in `tests/app/lint/<rule-name>.test.ts` with `ruleTester` (or `scriptRuleTester` for cases parsed as JavaScript) from `#src/shared/lib/rule-tester.ts`; an expected error whose `data` its message has no placeholder for fails the file (the RuleTester alone would ignore it). A test of a file that is no module (a JSON manifest, a stylesheet, a document) has no module to mirror and goes in `tests/files/<name>.test.ts` (`tests/files/rule-kit-exports.test.ts` tests this package's `package.json`); `house/package-layout` reports such a test under `tests/app/` or `tests/shared/`.
5. Fix what it reports across the workspace in the same change; `npm run lint:rule -- <rule...> [package...]` lists what it reports, naming packages by package name such as `@microeinhundert/atlas-site` (below).

### The template to copy

Copy `prefer-record-is-empty`, the smallest rule that passes this package's strict lint as it stands (`Option` and `Array` combinators over `if` chains, the `unwrapSyntax` and `isReferenceTo` helpers, `defineRule` with `meta.messages`): its rule file `src/app/lint/prefer-record-is-empty.ts`, its entry `'prefer-record-is-empty': preferRecordIsEmpty` (and the import) in `src/app/lint/registry/effect-rules.ts`, its line `'house/prefer-record-is-empty': 'error'` in `HOUSE_RULES` of `src/app/house-rules.ts`, and its suite `tests/app/lint/prefer-record-is-empty.test.ts`.

## Modules that run before Effect loads

A module that may not import Effect, such as a bin's check of the platform and Node version that runs on whatever Node starts it, is linted with `PRE_EFFECT_MODULE_RULES` (`@microeinhundert/oxlint-config/pre-effect-module`), one override in the package's configuration: `{ files: [...], rules: PRE_EFFECT_MODULE_RULES }`, with a comment that says why those files may not import Effect. It turns off every rule that asks for a module, a service or an idiom of Effect in place of the language's own arrays, strings, numbers and errors and the platform's globals and builtins (`src/app/pre-effect-module.ts`); a new rule of that kind joins it.

## Performance kernels

A module whose measured cost rules out the Effect or immutable form is linted with `PERFORMANCE_KERNEL_RULES` (`@microeinhundert/oxlint-config/performance-kernel`, `src/app/performance-kernel.ts`), one override in the package's configuration: `{ files: [...], rules: PERFORMANCE_KERNEL_RULES }`, with a comment that states the measurement and why the module's steps stay short. It lifts the loop, mutation and readonly-type rules, the limits on a function's size, parameters, depth and nested callbacks, the complexity limit and the `prefer-effect-array` and `prefer-effect-string` rules. It is allowed only for a module that reads or fills typed buffers in place at the cost of one operation per character or byte (a scanner over megabytes of text, a codec) and where the immutable form was measured slower by an order of magnitude; the file stays small, and a rule the module needs beyond the list (a restricted property, a destructuring) is turned off beside the preset with its own reason, not added to the preset. Everything else, such as a module that is merely long or branchy, is split instead.

## The switch of a coverage run

`COVERAGE` (`@microeinhundert/oxlint-config/coverage-run`, `src/app/coverage-run.ts`) is whether the test run is a package's `npm run test:coverage`, which sets `HOUSE_COVERAGE` (`HOUSE_COVERAGE=true vp test`). Every package's `vite.config.ts` imports it and sets `coverage.enabled` from it, so no configuration reads the variable itself. The module runs its `Config` read with `Effect.runSync`, since Vite loads a configuration outside any application runtime; it is the one module this package's configuration exempts from `house/no-detached-effect-run` for that, so a detached run in a package's `vite.config.ts` is reported (a package whose build starts its own effects exempts its `vite.config.ts` in its own lint configuration).

## Asserting a message in a rule test

The `RuleTester` refuses an error that gives both `message` and `messageId`, so one case cannot check the id and the rendered text of a report. Assert the id by default: `messageId` names the message, and `data` gives the values its placeholders fill (`tests/app/lint/child-named-messages.test.ts`). When the text is the point (a message that must name its fix), add a separate case with `message:` alone, whose string is the whole rendered message (`tests/app/lint/no-long-boolean-expression.test.ts`). To assert only that a message names something (its fix, an accepted shape), check the message template itself: `assert.include(messageOf(rule, '<id>'), '<text>')` (`messageOf` of `tests/helpers/message-of.ts` fails the test for an id the rule does not declare) in an `it` inside a `describe` named after the rule, beside `ruleTester.run` (`vitest/require-top-level-describe` wants the `describe`; `tests/app/lint/no-encoded-failure-cause.test.ts`).

## Testing a rule of the `effecttsgo` plugin

The Oxlint probe (`tests/helpers/oxlint-probe.ts`) and the plain `oxlint` binary cannot load the `effecttsgo` plugin ("Unknown plugin"); only the effect-tsgo wrapper does. A test that needs what such a rule reports lints a module through `wrapperLint` (`tests/helpers/wrapper-lint.ts`: it writes the module to `tests/lint-probe/`, runs `effect-tsgo --tsrs-lint vp lint` on it and removes it) and asserts on the printed `effecttsgo(<rule>)` line, as `tests/app/house-lint.strict-effect-provide.test.ts` does. A run takes a few seconds, so keep it to one positive case and one control per rule, and use it from one test file at a time, since all runs share the fixture folder.

## Writing rule code against the node types

- `vite-plus/lint/plugins` exports `ESTree` node types by name for most nodes but not for `ESTree.Property` or `ESTree.Literal` (a type check reports `Namespace 'types_d_exports' has no exported member 'Property'`). Name them through `PropertyNode` and `LiteralNode` of `src/shared/lib/node-types.ts`, derived from the node union without a cast, as `IdentifierNode` is; do not restate the shape with `Extract` in a rule. `isNodeOfType('Property')` narrows to the same type.
- Match over the node union with the discriminator: `Match.value(node).pipe(Match.discriminator('type')('Identifier', …), …, Match.orElse(…))` infers the union of the branches' results. State the result with `Match.withReturnType<Result>()` as the first step when the branches return differently typed `Option.none()` or an object shape the first branch would otherwise fix (`receiverName` in `src/app/lint/no-dom-outside-primitives.ts`), and give an `orElse` that returns `Option.none` its type argument (`Match.orElse(Option.none<T>)`, `house/no-untyped-option-none-fallback`). A branch that needs more than one statement is a named function the branch calls, not a block inside the matcher.
- `Array.zip` over `call.arguments` keeps the argument type (`[Argument, string][]`), so no accessor is needed.

## The four lint limits that rule code meets

Rule code is mostly AST predicates and reports, so it meets the package's own limits on nearly every function (`HOUSE_RULES` in `src/app/house-rules.ts` and the `eslint/*` entries of `src/app/house-lint.ts`). Write each of these shapes at once instead of finding them in lint rounds:

| Limit                                                                                    | What it rejects                                                                       | The shape that satisfies it                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `eslint/max-params` (3)                                                                  | a fourth parameter                                                                    | A parameter object, destructured in the signature: `({ computed, key }: Keyed, name: string)` (`isKeyNamed` in `src/app/lint/no-discarded-failure-cause.ts`); pass `context` and the node together as one object when a helper needs more than three values.                   |
| `eslint/max-nested-callbacks` (3)                                                        | a fourth callback inside callbacks                                                    | A named helper at module level that the callback calls: `guardCalls` and `joinKind` in `src/app/lint/prefer-predicate-combinators.ts` hold what `kindOf` would otherwise nest in `Option.flatMap(…, (calls) => …)`.                                                            |
| `house/no-long-boolean-expression` (rejects three or more `&&`, `\|\|` and `!` operands) | `a && b && c`, also through a local `const`                                           | `Boolean.some([a, b, c])` (`Boolean.every` for `&&`) of `effect` where each operand is a `boolean`: `isKeyedUse` in `src/shared/lib/keyed-reads.ts`; `Predicate.or`/`Predicate.and` for predicates; or an early-return `if` per check.                                         |
| `house/prefer-effect-match`                                                              | an `if` that returns when a value equals a literal, and a ternary chain over literals | `Match.value(node).pipe(Match.discriminator('type')('Identifier', …), …, Match.orElse(…))` for the node union (`kindOf` in `src/app/lint/prefer-predicate-combinators.ts`). A two-way choice is no `Match`: return the exceptional case early from an `if` and the other last. |

## Comparing nodes and bindings

`Array.contains`, `Option.contains` and `Equal.equals` compare structurally (`Equal.asEquivalence()`), walking an AST node or a scope `Variable` through its parent links and caching on objects the scope manager owns. A rule asks whether two nodes or bindings are the same one by identity: `containsNode`/`listContainsNode` (`src/shared/lib/node-types.ts`) and `isAmongVariables` (`src/shared/lib/variable-bindings.ts`).

## Reading an installed package's exports

A rule that checks a name against what an installed package really exports (`house/no-rename-alias` against `effect`) reads the namespace once at module load, `const EXPORTS = await import('<package>')`, and walks it with `Record.toEntries` and `Predicate.hasProperty`/`Predicate.isObject` (`isMissing` in `src/app/lint/no-rename-alias.ts`). The obvious forms are each refused: `import * as` by `import/no-namespace`, `Reflect.get` by `house/no-reflect-get`, `Object.entries` by `eslint/no-restricted-properties`, and an `unknown`-valued dictionary type by `house/no-unsafe-dictionary-type`. Where the answer can be generated instead (`house/prefer-pipe`'s `effect-helper-names.ts`, from `scripts/generate-effect-helpers.ts`), a generated table keeps the rule synchronous.

## Running one rule over the workspace

`npm run lint:rule -- <rule...> [package...]` (in `packages/oxlint-config`; from the repository root, `npm run -s lint:rule --prefix packages/oxlint-config -- <rule...> [package...]`) lints every workspace package with a configuration of its own (a `vite.config.ts`), from the folders the root `package.json`'s `workspaces` globs name, once whatever the number of rules, and prints only the reports of the named rules (`no-throw` or `house/no-throw`), rule by rule, each report as `<package>/<file>:<line>:<column> <message>`, with the rule's count first. An argument that is a package's name names a package and every other names a rule, so `npm run lint:rule -- no-throw no-loops @microeinhundert/atlas-site` checks two rules in that package; one that is neither fails the run, listing the package names. The exemptions of `HOUSE_RULE_EXEMPTIONS`, `FILE_EXEMPTIONS` and the package's own configuration apply, so every report is a file the rule really checks. Name the packages by package name (`npm run lint:rule -- no-throw @microeinhundert/atlas-site @microeinhundert/atlas-ui`) to run fewer; two projects may each have a `site` folder, so a folder name names no package. A project's own rule is named by its namespace (`acme/no-bare-ignore-in-client-module`) and reports in the packages whose configuration enables it; before linting, the run reads each chosen package's resolved configuration (`vp lint --print-config`, about 2 s a package) and fails on a rule that is neither a house rule nor turned on by any of them, so a misspelled project rule fails rather than printing 0 reports. The rule has to be enabled in the configuration first (step 3 above). A run of the whole workspace takes about half a minute (three packages are linted at once) and prints one progress line per package to standard error while it runs, since each package is linted in full: Oxlint's command line cannot switch on a plugin rule alone.

## Every package's lint script

Every package's `lint` script is `house-lint`, this package's bin (`src/app/cli.ts`, linked into `node_modules/.bin` by `npm ci`): it runs `npx effect-tsgo --tsrs-lint vp lint` with the script's arguments, passes Oxlint's output through, and then prints one line, the same in every package: `Lint passed: 0 problems.` on standard output when Oxlint ends with 0, or `Lint failed with exit code <n>: the problems are listed above.` on standard error, ending with Oxlint's code (`src/shared/lib/package-lint.ts`). Oxlint prints nothing at all on success when it detects a coding agent (its `agent` output format), so without that line a clean `npm run -s lint | tail` looked the same as a run that never started. A bare `npx vp lint --fix` in a package fails while its configuration loads, with `Failed to load config` and a message that names the command to use (`npx effect-tsgo --tsrs-lint vp lint --fix <files>`, `WRAPPER_MISSING_MESSAGE` of `src/shared/lib/effect-tsgo-wrapper.ts`, tested in `tests/shared/lib/effect-tsgo-wrapper.test.ts`). A checkout from before the bin existed needs `npm ci` (or `npm rebuild @microeinhundert/oxlint-config`) to link it.

## Stylesheet comments

Oxlint reads no CSS, so the form of a stylesheet's comments (`docs/conventions.md`) is checked by a test: `tests/shared/lib/stylesheet-comments.workspace.test.ts` reads every stylesheet `git ls-files` lists and names each comment that `strayCommentLines` (`src/shared/lib/stylesheet-comments.ts`) rejects as `<path>:<line>`. This package's `turbo.json` adds the stylesheets below every package's `src/` to the inputs of `test` and `test:coverage`, so the test reruns when one changes; the test also fails on a tracked stylesheet outside them, which those inputs would miss.

## Applying every lint fix

`npm run lint:fix -- [package...]` (in `packages/oxlint-config`) fixes the workspace packages named by package name (`npm run lint:fix -- @microeinhundert/atlas-site`), all of them without a name, in one run (a name that is no package's name, such as the folder name `oxlint-config`, fails the run and lists the package names, instead of fixing 0 packages): it repeats `effect-tsgo --tsrs-lint vp lint --fix --fix-suggestions .` in each package until the report stops changing (at most six passes), since one fix can orphan an import or unlock another rule's fix, and then runs `vp fmt` over the package. It prints what no fix could repair. A plain `vp lint --fix` drops no orphaned import (`--fix-suggestions` does), fixes nothing outside its path arguments (`.` is needed), and leaves the output unformatted. Suggested fixes can change behavior, so review the diff it leaves.

## A rule that crashes

The plugin registers every rule through `guardedRule` (`src/shared/lib/guarded-rule.ts`): when a rule throws in `create` or in a visitor, the first crash becomes one diagnostic on the file being linted, with the cause first, then the cause it wraps and the first stack frame outside `node_modules`, and the rule does nothing for as long as the process lives: the rest of a lint run, or until an editor's language server restarts. Without it, Oxlint prints the full stack once for every linted file.

## After an Effect update

`src/shared/lib/effect-helper-names.ts` is generated from the installed Effect sources. Rewrite it with `npm run generate:effect-helpers`.

## Licenses

`src/app/lint/LICENSE` and `src/features/spacing/lib/LICENSE` keep the MIT notices of the upstream code some rules and the spacing policy derive from. The root `vite.config.ts` leaves every `LICENSE` file out of formatting (`**/LICENSE`).

## Development

Oxlint loads the package's modules before any subpath import resolves, so `src/` imports its neighbours relatively and the plugin is a default export. Vitest runs with `globals: true`, because `RuleTester` reports its cases through the global `describe` and `it`.
