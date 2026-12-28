# Writing and testing rule code

Read this when you write or test the code of a house rule: matching nodes, the options of a rule, the lint limits rule code meets, and the special test forms. The steps for adding a rule are in [Adding a rule](adding-a-rule.md).

## Options

A rule with options declares them in `meta.schema` and `defaultOptions` and reads them through `ruleOptions` of `src/shared/lib/rule-options.ts`, never by hand from `context.options[0]`: `const readOptions = ruleOptions(Schema.Struct({ allow: Schema.String.pipe(Schema.Array, Schema.withDecodingDefaultKey(Effect.succeed([]))) }))` once at module level (`src/app/lint/no-unsafe-effect-apis.ts`), then `readOptions(context.options[0]).allow` in `create`. Each key carries its own default (`Schema.withDecodingDefaultKey`, never `Schema.optionalKey` and a `?? x` after decoding). A rule configured without options, or with an option holding a key the schema does not describe, gets the defaults of every key (the object decodes as a whole, so the well-formed keys of such an option fall back too; the JSON schema in `meta.schema` rules that out first). A schema with a key that has no default fails at module load.

## Node types

- `vite-plus/lint/plugins` exports `ESTree` node types by name for most nodes but not for `ESTree.Property` or `ESTree.Literal` (a type check reports `Namespace 'types_d_exports' has no exported member 'Property'`). Use `LiteralNode` of `src/shared/lib/node-types.ts`, and for a property add an alias there the same way (`NodeOfType<'Property'>`) once a rule reads one; do not restate the shape with `Extract`.
- Match over the node union with the discriminator: `Match.value(node).pipe(Match.discriminator('type')('Identifier', …), …, Match.orElse(…))`. State the result with `Match.withReturnType<Result>()` as the first step when the branches return differently typed `Option.none()` or an object shape the first branch would otherwise fix (`receiverName` in `src/app/lint/no-dom-outside-primitives.ts`), and give an `orElse` that returns `Option.none` its type argument (`Match.orElse(Option.none<T>)`, `house/no-untyped-option-none-fallback`). A branch of more than one statement is a named function the branch calls.
- `Array.contains`, `Option.contains` and `Equal.equals` compare structurally, walking an AST node or a scope `Variable` through its parent links and caching on objects the scope manager owns. Ask whether two nodes or bindings are the same one with `containsNode`/`listContainsNode` (`src/shared/lib/node-types.ts`) and `isAmongVariables` (`src/shared/lib/variable-bindings.ts`).
- A rule that checks a name against what an installed package really exports (`house/no-rename-alias` against `effect`) reads the namespace once at module load, `const EXPORTS = await import('<package>')`, and walks it with `Record.toEntries` and `Predicate.hasProperty`/`Predicate.isObject` (`isMissing` in `src/app/lint/no-rename-alias.ts`); the obvious forms are each refused by a rule (`import * as`, `Reflect.get`, `Object.entries`, an `unknown`-valued dictionary type). Where the answer can be generated, a generated table keeps the rule synchronous (`effect-helper-names.ts`, from `scripts/generate-effect-helpers.ts`; rewrite it with `npm run generate:effect-helpers` after an Effect update).
- `ruleTester` fails a house rule's run when its module quotes a `Module.name` that `effect` does not export (`'Effect.timeoutTo'` in Effect 4), through `unknownEffectMembers` of `src/shared/lib/effect/effect-member-names.ts`; a name that is no member on purpose (a prefix, a type) is listed in `NOT_MEMBERS` there. Names in a row of `BANNED_MEMBERS` are checked only by `tests/shared/lib/effect/effect-helper-names.test.ts`.

## The lint limits that rule code meets

Rule code keeps the limits every package keeps, with no override of its own: it is the package's largest body of code, one configuration serves every package, and the shapes below are cheap once known (relaxing a limit for `src/app/lint/**` was weighed in #1989 and left). Rule code meets them on nearly every function. Write these shapes at once:

- `eslint/max-params` (3): a parameter object destructured in the signature, `({ computed, key }: Keyed, name: string)` (`isKeyNamed` in `src/app/lint/no-discarded-failure-cause.ts`); pass `context` and the node as one object when a helper needs more than three values.
- `eslint/max-nested-callbacks` (3): a named helper at module level that the callback calls (`guardCalls` and `joinKind` in `src/app/lint/prefer-predicate-combinators.ts`).
- `house/no-long-boolean-expression` (three or more `&&`, `||` and `!` operands, also through a local `const`): `Boolean.some([a, b, c])` or `Boolean.every` where each operand is a `boolean` (`isKeyedUse` in `src/shared/lib/effect/keyed-reads.ts`), `Predicate.or`/`Predicate.and` for predicates, or an early-return `if` per check.
- `house/prefer-effect-match` (an `if` that returns when a value equals a literal, a ternary chain over literals): `Match.value(node).pipe(Match.discriminator('type')(…), …)` for the node union (`kindOf` in `src/app/lint/prefer-predicate-combinators.ts`). A two-way choice is no `Match`: return the exceptional case early from an `if` and the other last.
- `house/require-multiline-objects` (an object literal or object type written on one line, also an inline parameter type such as `(node: { a: A; b: B })`): name the type as an `interface` at module level and write object literals one key per line; with `max-lines-per-function` close by, the named `interface` also keeps the function short.
- `house/no-inline-extract` (an `Extract<Event, { readonly _tag: 'Started' }>` in a parameter or result annotation: the formatter breaks the object type over several lines, which `max-lines-per-function` counts): name the member as a module-level alias, `type Started = Extract<Event, { readonly _tag: 'Started' }>`, and annotate with it.

## Testing

### Splitting a suite

A suite that outgrows the 250 lines of `eslint/max-lines` is split into files named `<rule>.<part>.test.ts` (`no-exit-failure-assertion.spellings.test.ts`). Every suite of the rule keeps the rule's own name, `ruleTester.run('house/<rule>', …)`: `ruleTester` fails a suite of a house rule that adds anything to it, and `tests/app/house-plugin.test.ts` names the file of a suite named after no rule. A comment above the call, or the names of the cases, says which part it tests.

### The imports of a case

`ruleTester` adds the imports of Effect that a case leaves out (`Effect.map(…)` alone), at the end of its code, so that the rule meets the binding it meets in a file, and fails a case in which a name of Effect still has none; a case about a name that is not Effect's imports it from elsewhere (`import { Effect } from 'other'`), since no file uses one it does not declare. Write the imports out where the case is about them.

### Asserting a message

The `RuleTester` refuses an error that gives both `message` and `messageId`. Assert the id by default, with `data` for its placeholders (`tests/app/lint/child-named-messages.test.ts`). When the text is the point (a message that must name its fix), add a separate case with `message:` alone, the whole rendered message (`tests/app/lint/no-long-boolean-expression.test.ts`). To assert only that a message names something, check the template: `assert.include(messageOf(rule, '<id>'), '<text>')` (`tests/helpers/message-of.ts` fails for an id the rule does not declare) in an `it` inside a `describe` named after the rule, beside `ruleTester.run` (`vitest/require-top-level-describe` wants the `describe`; `tests/app/lint/no-encoded-failure-cause.test.ts`).

### A rule of the `effecttsgo` plugin

The Oxlint probe (`tests/helpers/oxlint-probe.ts`) and the plain `oxlint` binary cannot load the `effecttsgo` plugin ("Unknown plugin"); only the effect-tsgo wrapper does. A test that needs what such a rule reports lints a module through `wrapperLint` (`tests/helpers/wrapper-lint.ts`: it writes the module to a hidden, git-ignored `tests/.lint-probe-*` folder, runs `effect-tsgo --tsrs-lint vp lint` on it and removes it) and asserts on the printed `effecttsgo(<rule>)` line (`tests/app/preset.strict-effect-provide.test.ts`). A run takes a few seconds: one positive case and one control per rule. For a table of probes, `wrapperLintAll` lints one module per row in one run (about 1.5 s whatever the number of rows) and returns the lines of each (`tests/helpers/wrapper-lint.test.ts`). Runs at once are safe: each lints in a folder of its own.

### Stylesheet comments

Oxlint reads no CSS, so `tests/shared/lib/stylesheet-comments.workspace.test.ts` reads every stylesheet `git ls-files` lists and names each comment that `strayCommentLines` (`src/shared/lib/stylesheet-comments.ts`) rejects. `turbo.json` adds the stylesheets below every package's `src/` to the inputs of `test` and `test:coverage`; the test also fails on a tracked stylesheet outside them, which those inputs would miss.
