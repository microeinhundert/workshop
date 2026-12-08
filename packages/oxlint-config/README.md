# @microeinhundert/oxlint-config

The house Oxlint configuration: the house rules (the `house` Oxlint plugin) and the shared preset (`HOUSE_PRESET`) that every TypeScript package of the workspace lints with.

`house/package-layout` finds the package from the file's own path (the nearest ancestor directory holding a `package.json`, read with `node:fs`, since a rule runs synchronously and Effect's `FileSystem` does not), never from the working directory, because Oxlint runs from the repository root, a package or an editor and lints files of several packages in one run.

## Adding a rule

1. Write the rule in `src/app/lint/<rule-name>.ts`.
2. Register it in the module of its area in `src/app/lint/registry/` (`effect-rules.ts`, `project-rules.ts`, `style-rules.ts`, `tests-rules.ts`, `types-rules.ts` or `ui-rules.ts`), which `src/app/plugin.ts` merges; a new area is a new module there and one spread in the plugin. `tests/app/plugin.test.ts` fails for a rule module that no area module lists, or that two list. A rule that only bans a few members of a module (`Effect.runPromise`, `Reflect.get`) is no module of its own: it is a row of `BANNED_MEMBERS` in `src/app/lint/registry/banned-member-rules.ts` (its name, description, members, message and, for a package other than `effect`, its packages), tested by the table of `tests/app/lint/registry/banned-member-rules.test.ts`. Each row stays a rule of its own, so a package's configuration turns it off file by file; one rule with the members in its options could not be, since Oxlint replaces a rule's options between overlapping overrides instead of merging them.
3. Enable it as an error in `HOUSE_RULES` of `src/app/house-rules.ts`, or, for a rule that checks only source or only tests, in the override of `HOUSE_RULE_EXEMPTIONS` that covers those files (`src/**` or `tests/**`), where it does not run on the others; exempt files where it legitimately does not apply, with the reason, in `HOUSE_RULE_EXEMPTIONS` or in the configuration of the package the files belong to. The same test fails for a registered rule that `HOUSE_RULES` does not name (a rule enabled only by one package's own configuration joins `ENABLED_BY_A_PACKAGE` there), so a rule written and never enabled fails the run.
4. Test it in `tests/app/lint/<rule-name>.test.ts` with `ruleTester` (or `scriptRuleTester` for cases parsed as JavaScript) from `#src/shared/lib/rule-tester.ts`; an expected error whose `data` its message has no placeholder for fails the file (the RuleTester alone would ignore it). The rule's examples and fixtures (code, file names, JSDoc) use project-neutral names (`site`, `atlas`, `kit`), never a project's name or a name built on it: this package is shared, and the `mention` check of `@microeinhundert/workspace-checks` fails on a project's name in it. A test of a file that is no module (a JSON manifest, a stylesheet, a document) has no module to mirror and goes in `tests/files/<name>.test.ts` (`tests/files/rule-kit-exports.test.ts` tests this package's `package.json`); `house/package-layout` reports such a test under `tests/app/` or `tests/shared/`.
5. Fix what it reports across the workspace in the same change; `npm run lint:rule -- <rule...> [package...]` lists what it reports, naming packages by package name such as `@microeinhundert/atlas-site` (below).
6. Document it where the convention it enforces is written: `git grep -n "house/<a neighbouring rule>" -- '*.md'` finds the lines that name sibling rules (`docs/conventions.md`, the playbooks in `.agents/skills/`, a package's README); name the new rule there, and in `src/app/pre-effect-module.ts` when it asks for an Effect module that modules running before Effect loads cannot import. When no document names a sibling rule (most style rules), the rule's `meta.docs.description` and its messages are its documentation, and a line here is needed only for a choice it makes on purpose that a reader would not guess, under "What the rules leave out on purpose".

### The template to copy

Copy `prefer-record-is-empty`, the smallest rule that passes this package's strict lint as it stands (`Option` and `Array` combinators over `if` chains, the `unwrapSyntax` and `isReferenceTo` helpers, `defineRule` with `meta.messages`): its rule file `src/app/lint/prefer-record-is-empty.ts`, its entry `'prefer-record-is-empty': preferRecordIsEmpty` (and the import) in `src/app/lint/registry/effect-rules.ts`, its line `'house/prefer-record-is-empty': 'error'` in `HOUSE_RULES` of `src/app/house-rules.ts`, and its suite `tests/app/lint/prefer-record-is-empty.test.ts`. Those are the places a new rule is registered: the rule file, its test, the import and entry in the area registry, its severity in `HOUSE_RULES` and the documentation (steps 1 to 6 above). A rule that reads `pipe` calls reads them through `src/shared/lib/pipe-calls.ts` (`pipeCall`, `isPipeMethod`, `isPipeFunction`), which take `value.pipe(f)`, `pipe(value, f)` and `Function.pipe(value, f)` alike, rather than matching `pipe` by hand.

A rule with options (the template has none) declares them in `meta.schema` and `defaultOptions` and reads them through `ruleOptions` of `src/shared/lib/rule-options.ts`, never by hand from `context.options[0]`: `const readOptions = ruleOptions(Schema.Struct({ allow: Schema.String.pipe(Schema.Array, Schema.withDecodingDefaultKey(Effect.succeed([]))) }))` once at module level (`src/app/lint/no-unsafe-effect-apis.ts`), then `readOptions(context.options[0]).allow` in `create`. It decodes the object with the `Schema`; each key carries its own default (`Schema.withDecodingDefaultKey`, never `Schema.optionalKey` and a `?? x` after decoding), so a key the option leaves out is filled by the decoding. A rule configured without options, or an option with any key the schema does not describe, gives the defaults of every key (the schema decoded from `{}`; the object decodes as a whole, so the well-formed keys of such an option fall back too, which its JSON schema in `meta.schema` rules out first); a schema with a key that has no default fails at module load. `src/shared/lib/imported-names.ts` builds its list of imported functions on it.

## Modules that run before Effect loads

A module that may not import Effect, such as a bin's check of the platform and Node version that runs on whatever Node starts it, is linted with `PRE_EFFECT_MODULE_RULES` (`@microeinhundert/oxlint-config/pre-effect-module`), one override in the package's configuration: `{ files: [...], rules: PRE_EFFECT_MODULE_RULES }`, with a comment that says why those files may not import Effect. It turns off every rule that asks for a module, a service or an idiom of Effect in place of the language's own arrays, strings, numbers and errors and the platform's globals and builtins (`src/app/pre-effect-module.ts`); a new rule of that kind joins it.

## Performance kernels

A module whose measured cost rules out the Effect or immutable form is linted with `PERFORMANCE_KERNEL_RULES` (`@microeinhundert/oxlint-config/performance-kernel`, `src/app/performance-kernel.ts`), one override in the package's configuration: `{ files: [...], rules: PERFORMANCE_KERNEL_RULES }`, with a comment that states the measurement and why the module's steps stay short. It lifts the loop, mutation and readonly-type rules, the limits on a function's size, parameters, depth and nested callbacks, the complexity limit and the `prefer-effect-array` and `prefer-effect-string` rules. It is allowed only for a module that reads or fills typed buffers in place at the cost of one operation per character or byte (a scanner over megabytes of text, a codec) and where the immutable form was measured slower by an order of magnitude; the file stays small, and a rule the module needs beyond the list (a restricted property, a destructuring) is turned off beside the preset with its own reason, not added to the preset. Everything else, such as a module that is merely long or branchy, is split instead.

## The switch of a coverage run

`COVERAGE` (`@microeinhundert/oxlint-config/coverage-run`, `src/app/coverage-run.ts`) is whether the test run is a package's `npm run test:coverage`, which sets `HOUSE_COVERAGE` (`HOUSE_COVERAGE=true vp test`). Every package's `vite.config.ts` imports it and sets `coverage.enabled` from it, so no configuration reads the variable itself. The module runs its `Config` read with `Effect.runSync`, since Vite loads a configuration outside any application runtime; it is the one module this package's configuration exempts from `house/no-detached-effect-run` for that, so a detached run in a package's `vite.config.ts` is reported (a package whose build starts its own effects exempts its `vite.config.ts` in its own lint configuration).

## Asserting a message in a rule test

The `RuleTester` refuses an error that gives both `message` and `messageId`, so one case cannot check the id and the rendered text of a report. Assert the id by default: `messageId` names the message, and `data` gives the values its placeholders fill (`tests/app/lint/child-named-messages.test.ts`). When the text is the point (a message that must name its fix), add a separate case with `message:` alone, whose string is the whole rendered message (`tests/app/lint/no-long-boolean-expression.test.ts`). To assert only that a message names something (its fix, an accepted shape), check the message template itself: `assert.include(messageOf(rule, '<id>'), '<text>')` (`messageOf` of `tests/helpers/message-of.ts` fails the test for an id the rule does not declare) in an `it` inside a `describe` named after the rule, beside `ruleTester.run` (`vitest/require-top-level-describe` wants the `describe`; `tests/app/lint/no-encoded-failure-cause.test.ts`).

## Testing a rule of the `effecttsgo` plugin

The Oxlint probe (`tests/helpers/oxlint-probe.ts`) and the plain `oxlint` binary cannot load the `effecttsgo` plugin ("Unknown plugin"); only the effect-tsgo wrapper does. A test that needs what such a rule reports lints a module through `wrapperLint` (`tests/helpers/wrapper-lint.ts`: it writes the module to a `tests/lint-probe-*` folder of its own, runs `effect-tsgo --tsrs-lint vp lint` on it and removes it) and asserts on the printed `effecttsgo(<rule>)` line, as `tests/app/preset.strict-effect-provide.test.ts` does. A run takes a few seconds, so keep it to one positive case and one control per rule. Where one rule needs a table of probes (the ownership split between `house/prefer-pipe` and `effecttsgo/missed-pipeable-opportunity`, a row for each call a house list names), lint them all in one run with `wrapperLintAll`, which writes one module per row to one fixture folder and returns the report lines of each (`outputs`), and assert each row against its own lines (`tests/app/preset.missed-pipeable-opportunity.test.ts`): a run costs about 1.5 s whatever the number of rows, so a table of six rows is no longer six runs. Runs at once are safe: each lints in a fixture folder of its own.

## Writing rule code against the node types

- `vite-plus/lint/plugins` exports `ESTree` node types by name for most nodes but not for `ESTree.Property` or `ESTree.Literal` (a type check reports `Namespace 'types_d_exports' has no exported member 'Property'`). Name them through `PropertyNode` and `LiteralNode` of `src/shared/lib/node-types.ts`, derived from the node union without a cast, as `IdentifierNode` is; do not restate the shape with `Extract` in a rule. `isNodeOfType('Property')` narrows to the same type.
- Match over the node union with the discriminator: `Match.value(node).pipe(Match.discriminator('type')('Identifier', …), …, Match.orElse(…))` infers the union of the branches' results. State the result with `Match.withReturnType<Result>()` as the first step when the branches return differently typed `Option.none()` or an object shape the first branch would otherwise fix (`receiverName` in `src/app/lint/no-dom-outside-primitives.ts`), and give an `orElse` that returns `Option.none` its type argument (`Match.orElse(Option.none<T>)`, `house/no-untyped-option-none-fallback`). A branch that needs more than one statement is a named function the branch calls, not a block inside the matcher.
- `Array.zip` over `call.arguments` keeps the argument type (`[Argument, string][]`), so no accessor is needed.

## The four lint limits that rule code meets

Rule code is mostly AST predicates and reports, so it meets the package's own limits on nearly every function (`HOUSE_RULES` in `src/app/house-rules.ts` and the `eslint/*` entries of `src/app/preset.ts`). Write each of these shapes at once instead of finding them in lint rounds:

| Limit                                                                                    | What it rejects                                                                       | The shape that satisfies it                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `eslint/max-params` (3)                                                                  | a fourth parameter                                                                    | A parameter object, destructured in the signature: `({ computed, key }: Keyed, name: string)` (`isKeyNamed` in `src/app/lint/no-discarded-failure-cause.ts`); pass `context` and the node together as one object when a helper needs more than three values.                   |
| `eslint/max-nested-callbacks` (3)                                                        | a fourth callback inside callbacks                                                    | A named helper at module level that the callback calls: `guardCalls` and `joinKind` in `src/app/lint/prefer-predicate-combinators.ts` hold what `kindOf` would otherwise nest in `Option.flatMap(…, (calls) => …)`.                                                            |
| `house/no-long-boolean-expression` (rejects three or more `&&`, `\|\|` and `!` operands) | `a && b && c`, also through a local `const`                                           | `Boolean.some([a, b, c])` (`Boolean.every` for `&&`) of `effect` where each operand is a `boolean`: `isKeyedUse` in `src/shared/lib/keyed-reads.ts`; `Predicate.or`/`Predicate.and` for predicates; or an early-return `if` per check.                                         |
| `house/prefer-effect-match`                                                              | an `if` that returns when a value equals a literal, and a ternary chain over literals | `Match.value(node).pipe(Match.discriminator('type')('Identifier', …), …, Match.orElse(…))` for the node union (`kindOf` in `src/app/lint/prefer-predicate-combinators.ts`). A two-way choice is no `Match`: return the exceptional case early from an `if` and the other last. |

## What the rules leave out on purpose

The rules match the spellings this workspace writes, not every spelling the language allows. Each spelling a rule follows costs code and a test suite, and is paid for again in every rule that resolves names, while the house rules already push code to one spelling (`house/no-rename-alias` bans a module-scope rename, `house/no-array-destructuring` and the lint's limits keep code direct). So a rule may miss code written in an unusual form, and the gaps below are accepted. A reviewer sees the unusual form; when one turns up in real code that should have been reported, write the code in the usual form, or, when the form is needed, add it to the rule with its test.

### Names (`referencePath` of `src/shared/lib/references.ts`)

A reference resolves when it is an import of the package under any local name (`import { Effect as Fx } from 'effect'`, `import * as Fx from 'effect/Effect'`), a member written with a dot, a qualified type name, behind the TypeScript wrappers, or a global, read directly or from `globalThis`, `window` or `self` (the workspace writes `globalThis.String.raw` and `globalThis.RegExp` to reach the globals Effect's modules shadow, so that owner is no edge case). These do not resolve:

| Spelling                                | Example                                                       | Why it is accepted                                                                                                                       |
| --------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| A `const` alias of a module or a member | `const run = Effect.runPromise; run(program)`                 | `house/no-rename-alias` bans a module-scope rename; a local one is rare, and following alias chains cost every rule that resolves names. |
| A destructuring of a module or a global | `const { runPromise } = Effect`, `const { URL } = globalThis` | The workspace reads members with a dot; destructuring a module only hides what is called.                                                |
| A computed member                       | `Effect['runPromise']`, ``Object[`assign`]``                  | Written only to dodge a rule.                                                                                                            |

The miss works both ways: a rule that reports a call misses it under such a spelling, and a rule that allows a call (an `Effect.catch` handler for `house/no-manual-tag-comparison`, a `Match.when` pattern for `house/no-manual-tagged-construction`) does not recognise it under one either, and reports what it would otherwise allow. Write the plain spelling.

### Calls

- `house/no-mutation` does not look through `Function.prototype.call` and `apply`: `Object.assign.call(null, target, source)` and `Array.prototype.push.call(items, 1)` are not reported. Nobody writes them to mutate; they would be written to get past the rule.

### Rules that match their common form

Four rules once followed every form of what they look for, and each form came with its own code and tests. They now match the forms the workspace writes, which `npm run lint:rule` showed by reporting the same before and after the cut. A reviewer catches the rest; a form that turns up in real code goes back into the rule with its test.

- `house/no-swallowed-file-system-error` reports a recovery applied directly to a call on `fileSystem` (or `<owner>.fileSystem`): the first step of its `pipe`, or a data-first call on it. Recoveries are `orElseSucceed`, `option`, `ignore`, a recovering inline handler of `catch`/`catchEager`, `catchTag`/`catchTags` of `PlatformError`, `catchReason`/`catchReasons` of its `Unknown` reason, a recovering `orElse` of those four that is handed a `PlatformError` or some of its reasons, or a blind `match`/`matchEffect`/`matchEager`. An inline handler none of whose returned branches fails again (`Effect.fail`, `failSync`, `failCause`, `failCauseSync`, `die`, also inside a ternary, `&&`/`||` or an `if` of its body) is allowed. A recovery after `exists` is reported with its own message (`swallowedExistsError`): `exists` answers `false` for a missing file itself, so the recovery can only turn a permission failure or an `EIO` into "not there"; let the failure through or map it. It misses:
  - a recovery behind another step: `fileSystem.readFile(f).pipe(Effect.map(parse), Effect.orElseSucceed(() => ''))`;
  - a call behind a local helper or an `Effect.fn` body: `read(f).pipe(Effect.ignore)`;
  - a discarded `Effect.exit`/`Effect.result` and the finalizer forms (`ensuring`, `onExit`);
  - a handler that is not an inline function: `Effect.catchTag('PlatformError', handler)`, `Effect.catch(function* () { … })`;
  - a tag array, a tag held in a name or spread handlers in `catchTag`/`catchTags` (neither handler nor `orElse` is judged then), a `return` inside a loop, `switch` or `try` of a handler, and `match` with a named `onFailure`;
  - the service bound under another name or destructured, which `house/service-binding-name` rules out anyway.

  So the `failingHandlerFactories` and `loggingHandlers` options are gone.

- `house/no-raw-child-process-spawn` reports a `spawn` read on the `ChildProcessSpawner` service or on a value yielded from it (through `const` names), `string`/`lines` in tests, and a `yield*` of a `ChildProcess.make` command (a call or a tagged template, in place or through a `const`). It misses a command run by another `Effect` function (`Effect.scoped(command)`, a piped command), a destructured `spawn`, a spawner known only by its type or passed to `use`, and accessors called on the service key.
- `house/no-reduce-accumulator-copy` reports, in a reducer written in place for `reduce`/`reduceRight` or `Array.reduce`/`Array.reduceRight`:
  - a spread of the accumulator or of one of its properties;
  - a data-first `Array.append`, `appendAll`, `prepend`, `prependAll`, `Record.set` or `Struct.assign` on the accumulator.

  It misses other copiers (`Object.assign({}, acc)`, `acc.concat(x)`, `acc.slice()`, `Array.from(acc)`), data-last or piped copiers, a reducer passed by name, a destructured or aliased accumulator, and a copy in a callback nested in the reducer.

- `house/no-known-value-widening` reports a known value (a literal, object, array, function, class, `new` or unary expression, or a `const` holding one, one step away) given to a broad type: `unknown`, `object`, an open dictionary, an anonymous object type, or `Record<string | number | symbol | PropertyKey, V>`. The type has to be written out where the value goes: on a `const`, a class property, a `return`, an arrow body or an `as`. The rule also reports `Record.get`/`Record.has` with `<string, V>` on a known table, and `Schema.Literals` of a non-array. It misses:
  - type aliases, `Readonly<…>` wrappers and aliased or union keys;
  - a value passed through two `const`s;
  - destructuring, parameter defaults, assignment to an annotated `let` and `<T>x` assertions;
  - data-last `Record.get`;
  - the other keyed `Record` functions.
- `house/prefer-pipe` reports a nest of more than two data-first calls, and a call whose subject is a `pipe` when the generated tables (`DUAL_THRESHOLDS`, `FIRST_ARGUMENTS`, `UNARY_STEPS`) prove it data-first. It no longer looks through parentheses. A `pipe` subject of a helper whose data-first form is told only by the kind of a later argument (`Effect.catchTag`, `Effect.withSpan`, `Effect.forEach`, `Effect.replicateEffect`) is reported only when the call passes more arguments than the data-last form takes (`Effect.catchTag(pipe(…), 'Tag', f, orElse)`), and stays otherwise (`Effect.catchTag(pipe(…), 'Tag', f)`).

### Thin wrappers

`house/no-thin-wrapper` reports a named function whose body only calls another function with its own parameters, unchanged and in order (`const save = (row) => store(row)`): the name adds a hop, not meaning, and anti-slop rule sets single it out in generated code. It leaves out, on purpose, the wrappers that do carry something:

- a declared return type or type parameters, or a call with type arguments (the wrapper fixes a type);
- a callee read from a table or a constant (`TABLE.get`, `PATTERN.test`);
- a function read anywhere but as a callee, since a callback is handed more arguments than it forwards (`Array.map(rows, save)` passes the index);
- an inline callback, a method, a destructured or defaulted parameter.

An exported wrapper that another module passes around is still reported, since the rule reads one file.

## Comparing nodes and bindings

`Array.contains`, `Option.contains` and `Equal.equals` compare structurally (`Equal.asEquivalence()`), walking an AST node or a scope `Variable` through its parent links and caching on objects the scope manager owns. A rule asks whether two nodes or bindings are the same one by identity: `containsNode`/`listContainsNode` (`src/shared/lib/node-types.ts`) and `isAmongVariables` (`src/shared/lib/variable-bindings.ts`).

## Reading an installed package's exports

A rule that checks a name against what an installed package really exports (`house/no-rename-alias` against `effect`) reads the namespace once at module load, `const EXPORTS = await import('<package>')`, and walks it with `Record.toEntries` and `Predicate.hasProperty`/`Predicate.isObject` (`isMissing` in `src/app/lint/no-rename-alias.ts`). The obvious forms are each refused: `import * as` by `import/no-namespace`, `Reflect.get` by `house/no-reflect-get`, `Object.entries` by `eslint/no-restricted-properties`, and an `unknown`-valued dictionary type by `house/no-unsafe-dictionary-type`. Where the answer can be generated instead (`house/prefer-pipe`'s `effect-helper-names.ts`, from `scripts/generate-effect-helpers.ts`), a generated table keeps the rule synchronous.

## Running one rule over the workspace

`npm run lint:rule -- <rule...> [package...] [--progress]` (in `packages/oxlint-config`; from the repository root, `npm run -s lint:rule --prefix packages/oxlint-config -- <rule...> [package...] [--progress]`) lists what rules report across the workspace. Its usage, the arguments and the flags are those of `npm run lint:rule -- --help` (the command is built with `effect/cli` in `scripts/lint-rule-command.ts`, which holds the one description and is tested with `Command.runWith` in `tests/scripts/lint-rule-command.test.ts`; `scripts/lint-rule.ts` only runs it); this section holds what `--help` does not say.

- **What it lints**: every workspace package with a configuration of its own (a `vite.config.ts`), from the folders the root `package.json`'s `workspaces` globs name, once whatever the number of rules, since each package is linted in full (Oxlint's command line cannot switch on a plugin rule alone). A run of the whole workspace takes about half a minute, three packages at a time.
- **What it prints**: only the reports of the named rules (`no-throw` or `house/no-throw`), rule by rule, with the rule's count first, each report as `<path>:<line>:<column> <message>`. The path is the file's path from the repository root (`projects/acme/apps/site/src/app/worker.ts:12:3 …`, the package's folder followed by the file), so it goes straight to an editor, `git`, `npx vp fmt` or a lint run without mapping a package name to its folder.
- **Naming packages**: by package name (`npm run lint:rule -- no-throw no-loops @microeinhundert/atlas-site` checks two rules in that package), since two projects may each have a `site` folder. An argument that is a package's name names a package and every other names a rule; one that is neither fails the run, listing the package names.
- **Exemptions**: those of `HOUSE_RULE_EXEMPTIONS`, `FILE_EXEMPTIONS` and the package's own configuration apply, so every report is a file the rule really checks. The rule has to be enabled in the configuration first (step 3 above).
- **A project's rule**: named by its namespace (`acme/no-bare-ignore-in-client-module`), it reports in the packages whose configuration enables it. Before linting, the run reads each chosen package's resolved configuration (`vp lint --print-config`, about 2 s a package) and fails on a rule that is neither a house rule nor turned on by any of them, so a misspelled project rule fails rather than printing 0 reports.
- **Progress**: `--progress` (anywhere among the arguments) prints a `linting <package>...` and a `linted <package>: N report(s)` line per package to standard error while the run goes on, to see that a long run still advances; a failed run names the package by its package name.

## Every package's lint script

Every package's `lint` script is `house-lint`, this package's bin (`src/app/cli.ts`, linked into `node_modules/.bin` by `npm ci`): it runs `npx effect-tsgo --tsrs-lint vp lint` with the script's arguments, passes Oxlint's output through, and then prints one line, the same in every package: `Lint passed: 0 problems.` on standard output when Oxlint ends with 0, or `Lint failed with exit code <n>: the problems are listed above.` on standard error, ending with Oxlint's code (`src/shared/lib/package-lint.ts`). Oxlint prints nothing at all on success when it detects a coding agent (its `agent` output format), so without that line a clean `npm run -s lint | tail` looked the same as a run that never started. A bare `npx vp lint --fix` in a package fails while its configuration loads, with `Failed to load config` and a message that names the command to use (`npx effect-tsgo --tsrs-lint vp lint --fix <files>`, `WRAPPER_MISSING_MESSAGE` of `src/shared/lib/effect-tsgo-wrapper.ts`, tested in `tests/shared/lib/effect-tsgo-wrapper.test.ts`). A run with `--fix`, `--fix-suggestions` or `--fix-dangerously` first lints once without fixing (`-f json`) and refuses to fix, printing `Lint fix refused: …` and ending with 1, when the report holds a diagnostic with no rule, a file Oxlint cannot parse: Oxlint recovers from a syntax error and still applies fixes to the recovered tree, and the `effecttsgo(sync-to-succeed)` fixer then collapses arrow bodies and drops a closing brace (#1396; `npm run lint:fix` does not make this check). A checkout from before the bin existed needs `npm ci` (or `npm rebuild @microeinhundert/oxlint-config`) to link it.

## Stylesheet comments

Oxlint reads no CSS, so the form of a stylesheet's comments (`docs/conventions.md`) is checked by a test: `tests/shared/lib/stylesheet-comments.workspace.test.ts` reads every stylesheet `git ls-files` lists and names each comment that `strayCommentLines` (`src/shared/lib/stylesheet-comments.ts`) rejects as `<path>:<line>`. This package's `turbo.json` adds the stylesheets below every package's `src/` to the inputs of `test` and `test:coverage`, so the test reruns when one changes; the test also fails on a tracked stylesheet outside them, which those inputs would miss.

## Applying every lint fix

`npm run lint:fix -- [package...]` (in `packages/oxlint-config`; its usage is that of `npm run lint:fix -- --help`: the command is built with `effect/cli` in `scripts/lint-fix-command.ts`, like `lint:rule`, tested with `Command.runWith` in `tests/scripts/lint-fix-command.test.ts`, and `scripts/lint-fix.ts` only runs it) fixes the workspace packages named by package name (`npm run lint:fix -- @microeinhundert/atlas-site`), all of them without a name, in one run (a name that is no package's name, such as the folder name `oxlint-config`, fails the run and lists the package names, instead of fixing 0 packages): it repeats `effect-tsgo --tsrs-lint vp lint --fix --fix-suggestions .` in each package until the report stops changing (at most six passes), since one fix can orphan an import or unlock another rule's fix, and then runs `vp fmt` over the package. It prints what no fix could repair. A plain `vp lint --fix` drops no orphaned import (`--fix-suggestions` does), fixes nothing outside its path arguments (`.` is needed), and leaves the output unformatted. Suggested fixes can change behavior, so review the diff it leaves.

## A rule that crashes

The plugin registers every rule through `guardedRule` (`src/shared/lib/guarded-rule.ts`): when a rule throws in `create` or in a visitor, the first crash becomes one diagnostic on the file being linted, with the cause first, then the cause it wraps and the first stack frame outside `node_modules`, and the rule does nothing for as long as the process lives: the rest of a lint run, or until an editor's language server restarts. Without it, Oxlint prints the full stack once for every linted file.

## After an Effect update

`src/shared/lib/effect-helper-names.ts` is generated from the installed Effect sources. Rewrite it with `npm run generate:effect-helpers`.

## Licenses

`src/app/lint/LICENSE` and `src/features/spacing/lib/LICENSE` keep the MIT notices of the upstream code some rules and the spacing policy derive from. The root `vite.config.ts` leaves every `LICENSE` file out of formatting (`**/LICENSE`).

## Development

Oxlint loads the package's modules before any subpath import resolves, so `src/` imports its neighbours relatively and the plugin is a default export. Vitest runs with `globals: true`, because `RuleTester` reports its cases through the global `describe` and `it`.
