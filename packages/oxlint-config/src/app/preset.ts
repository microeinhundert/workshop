import { strict } from '@effect/tsgo/oxlint-presets';
import type { OxlintConfig } from 'vite-plus/lint';

import { EFFECT_REPLACEMENT_RULES } from '../shared/model/effect-replacements.ts';
import { FILE_EXEMPTIONS } from '../shared/model/file-exemptions.ts';
import { RELATIVE_IMPORT_GLOBS } from '../shared/model/relative-imports.ts';
import { checkWrapper } from './check-wrapper.ts';
import { HOUSE_PLUGIN } from './house-plugin.ts';
import { HOUSE_RULE_EXEMPTIONS } from './house-rule-exemptions.ts';
import { PERFECTIONIST_RULES } from './perfectionist-rules.ts';

/**
 * Import pattern that bans relative paths in favor of the package's subpath imports (`#src/`, `#tests/`, and
 * `#scripts/` or `#tooling/` for a package that has such a folder), which Node resolves natively. The preset applies it
 * to every package, so a package's configuration repeats none of it.
 */
const RELATIVE_IMPORT_PATTERN = {
  group: RELATIVE_IMPORT_GLOBS,
  message: 'Import through #src/, #tests/, or #scripts/ or #tooling/ where the package defines them, instead of a relative path.',
};

checkWrapper();

/**
 * The house Oxlint configuration: every stable category (all but `nursery`) as an error, Effect's strict preset, the
 * house rules, and the documented exemptions. Plugin paths resolve from the project root, where `vite.config.ts` lives.
 */
export const HOUSE_PRESET: OxlintConfig = {
  categories: {
    correctness: 'error',
    pedantic: 'error',
    perf: 'error',
    restriction: 'error',
    style: 'error',
    suspicious: 'error',
  },
  // Effect's strict preset: the `effecttsgo` plugin with every Effect language-service rule as an error.
  extends: [strict],
  jsPlugins: ['eslint-plugin-perfectionist', '@microeinhundert/oxlint-config/plugin'],
  options: {
    reportUnusedDisableDirectives: 'error',
    typeAware: true,
    // The typecheck task reports the same compiler diagnostics for whole projects; lint keeps them so that linting only
    // the changed files, the gate run while working, still reports type errors (about 2 s of 11 s on the largest
    // package).
    typeCheck: true,
  },
  overrides: [...HOUSE_RULE_EXEMPTIONS, ...FILE_EXEMPTIONS],
  plugins: ['eslint', 'import', 'jsdoc', 'oxc', 'promise', 'typescript', 'unicorn', 'vitest'],
  rules: {
    ...EFFECT_REPLACEMENT_RULES,
    // effect/http, effect/rpc and effect/ai are adopted deliberately and pinned exactly.
    'effecttsgo/api-stability-leak': 'off',
    // From the `effect-native` preset, which the strict preset leaves out: Promises appear only at foreign boundaries.
    'effecttsgo/async-function': 'error',
    // From the `style` preset: a service id is its package, module path and class name. By default it checks services;
    // errors pass no identifier, so their schema identifier defaults to the `_tag` that `catchTag` matches.
    'effecttsgo/deterministic-keys': 'error',
    // Effect UI marks its whole API experimental; it is adopted deliberately from a snapshot pinned by commit (ADR
    // 0006).
    'effecttsgo/experimental-api-usage': 'off',
    // Reports every two-deep nest, data-first calls with more arguments included (`Effect.map(Effect.exit(task), f)`),
    // which the house convention leaves as they are, and its fixes undo `house/no-pipe-flat-map`; `house/prefer-pipe`
    // reports the nested forms the convention rejects.
    'effecttsgo/missed-pipeable-opportunity': 'off',
    // From the `style` preset: `Effect.forEach` and `Effect.all` name their concurrency, sequential included.
    'effecttsgo/missing-concurrency-option': 'error',
    // Data-first/data-last overloads (`Function.dual`) are for pipeable library modules; application operations are
    // called directly.
    'effecttsgo/missing-pipeable-signature': 'off',
    // Contradicts the house service definition (`house/consistent-service-definition`): a service class carries its
    // layers as the static `layer` and `layerNoDeps`, as Effect's own services do.
    'effecttsgo/no-static-layer-on-service': 'off',
    // From the `antipattern` preset, which the strict preset leaves out: a layer is provided at an entry point, and
    // below it code builds the layer with `Layer.build` (the playbook's "Composition root"). It reports only
    // `x.pipe(Effect.provide(layer))` not handed to a run; `house/no-bare-layer-provide` reports the bare
    // `Effect.provide(layer)` a helper returns or a constant holds.
    'effecttsgo/strict-effect-provide': 'error',
    // Contradicts the convention that every arrow function has a block body with an explicit return.
    'effecttsgo/unnecessary-arrow-block': 'off',
    'effecttsgo/unstable-api-usage': 'off',
    'eslint/arrow-body-style': ['error', 'always'],
    'eslint/capitalized-comments': 'off',
    'eslint/class-methods-use-this': 'off',
    'eslint/complexity': ['error', 10],
    'eslint/func-names': 'off',
    'eslint/func-style': ['error', 'expression'],
    // `x`, `y` and `z` are the names of coordinates, in image APIs such as purejsimage's crop offsets and in 3D scenes;
    // `h` and `$` are the view helper and update builder Effect UI hands every view and update function.
    'eslint/id-length': [
      'error',
      {
        exceptions: ['$', '_', 'h', 'x', 'y', 'z'],
        min: 2,
      },
    ],
    'eslint/init-declarations': 'off',
    'eslint/max-classes-per-file': 'off',
    'eslint/max-depth': ['error', 2],
    'eslint/max-lines': [
      'error',
      {
        max: 250,
        skipBlankLines: true,
        skipComments: true,
      },
    ],
    'eslint/max-lines-per-function': [
      'error',
      {
        max: 30,
        skipBlankLines: true,
        skipComments: true,
      },
    ],
    'eslint/max-nested-callbacks': ['error', 3],
    'eslint/max-params': ['error', 3],
    'eslint/max-statements': ['error', 10],
    'eslint/new-cap': 'off',
    'eslint/no-await-in-loop': 'off',
    'eslint/no-bitwise': 'off',
    'eslint/no-continue': 'off',
    // A bundler annotation (`/* @__PURE__ */`, `/* @__NO_SIDE_EFFECTS__ */`) has to sit inline, right before the call
    // or function it describes: a top-level call whose value nothing reads is dropped from a browser bundle only then
    // (#931).
    'eslint/no-inline-comments': [
      'error',
      {
        ignorePattern: '^\\s*@__(PURE|NO_SIDE_EFFECTS)__\\s*$',
      },
    ],
    'eslint/no-magic-numbers': 'off',
    'eslint/no-param-reassign': [
      'error',
      {
        props: true,
      },
    ],
    'eslint/no-plusplus': 'off',
    // TypeScript itself rejects a duplicate block-scoped, function or class declaration, so the rule finds nothing the
    // compiler misses. What it adds is a report on a Schema const paired with a type alias of the same name, which is
    // Effect's documented idiom (`const Person = Schema.Struct(…)` with `type Person = typeof Person.Type`,
    // `effect/src/Schema.ts:3591-3599`) and the house's (`ui-schema-type-name`).
    'eslint/no-redeclare': 'off',
    'eslint/no-restricted-imports': [
      'error',
      {
        patterns: [RELATIVE_IMPORT_PATTERN],
      },
    ],
    'eslint/no-ternary': 'off',
    'eslint/no-undefined': 'off',
    'eslint/no-underscore-dangle': 'off',
    'eslint/no-use-before-define': [
      'error',
      {
        classes: true,
        functions: true,
        variables: true,
      },
    ],
    'eslint/no-void': [
      'error',
      {
        allowAsStatement: true,
      },
    ],
    'eslint/one-var': ['error', 'never'],
    'eslint/prefer-arrow-callback': 'error',
    'eslint/prefer-destructuring': 'off',
    'eslint/prefer-named-capture-group': 'off',
    'eslint/sort-imports': 'off',
    'eslint/sort-keys': 'off',
    'eslint/sort-vars': 'off',
    'import/consistent-type-specifier-style': 'off',
    'import/exports-last': 'off',
    'import/group-exports': 'off',
    'import/max-dependencies': 'off',
    'import/no-default-export': 'error',
    'import/no-named-export': 'off',
    'import/no-relative-parent-imports': 'off',
    'import/prefer-default-export': 'off',
    // Effect's language service reads `@effect-leakable-service` on services that intentionally pass request-scoped
    // requirements through.
    'jsdoc/check-tag-names': [
      'error',
      {
        definedTags: ['effect-leakable-service'],
      },
    ],
    'jsdoc/require-param': 'off',
    'jsdoc/require-returns': 'off',
    // Off for `house/no-reduce-accumulator-copy`, which reports the same spreads in every reducer form (oxc misses the
    // Effect data-first `Array.reduce` and named reducers) and recommends `Array.mapAccum` where oxc's help says to
    // mutate the accumulator, which `house/no-mutation` bans (#1079). `PRE_EFFECT_MODULE_RULES` turns it back on, since
    // there `house/no-loops` and `house/no-mutation` are off and oxc's push advice is allowed.
    'oxc/no-accumulating-spread': 'off',
    'oxc/no-async-await': 'off',
    'oxc/no-optional-chaining': 'off',
    'oxc/no-rest-spread-properties': 'off',
    ...PERFECTIONIST_RULES,
    'promise/avoid-new': 'off',
    // Matches the parameter name `callback` or `cb` and calls of it, whatever the function is: an AST visitor, a stream
    // `pull` or an Effect handler is flagged as much as a Node-style callback, and no option scopes it. The codebase
    // has no Node-style callbacks (Promises appear only at foreign boundaries, which `effecttsgo/async-function`
    // enforces).
    'promise/prefer-await-to-callbacks': 'off',
    // Read Effect's `Effect.catch(effect, f)` as a Promise `.catch` call; Promises appear only at foreign boundaries
    // and `await` is banned by `effecttsgo/async-function`.
    'promise/prefer-await-to-then': 'off',
    'promise/valid-params': 'off',
    ...HOUSE_PLUGIN.rules,
    // Reports what `house/readonly-types` reports, `Array<T>` and `ReadonlyArray<T>` in every position it checks, so
    // one mistake gave two reports in two wordings (#1127). The house rule exempts only ambient declarations, which
    // mirror types another package owns, so all this rule adds there is the spelling `T[]`.
    'typescript/array-type': 'off',
    // Prefers `Record<K, V>` to an index signature, which `house/readonly-types` bans: the record type is mutable, so
    // `{ readonly [key: string]: V }` is the one way to write a readonly dictionary and the two rules would rewrite
    // each other.
    'typescript/consistent-indexed-object-style': 'off',
    // Cannot see that `yield*` of an Effect that never succeeds ends the generator, so in an `Effect.fn` with an early
    // `return;` it rejects the `return yield* failure` that `effecttsgo/missing-return-yield-star` asks for, and
    // `return`-less code breaks the other rule (#1473). The type check's `noImplicitReturns` (TS7030) still reports a
    // path that returns no value where another returns one.
    'typescript/consistent-return': 'off',
    'typescript/consistent-type-imports': [
      'error',
      {
        fixStyle: 'inline-type-imports',
      },
    ],
    'typescript/explicit-function-return-type': 'off',
    'typescript/explicit-member-accessibility': 'off',
    'typescript/explicit-module-boundary-types': 'off',
    // A defaulted parameter of an `Effect.fn` generator is typed `any` inside the body unless it is annotated, which
    // `typescript/no-unsafe-assignment` and `typescript/no-unsafe-return` report; the annotation
    // (`unreadable: number = 0`) is the one lint-clean form, so a parameter's trivially inferrable type is allowed.
    'typescript/no-inferrable-types': [
      'error',
      {
        ignoreParameters: true,
      },
    ],
    'typescript/no-invalid-void-type': 'off',
    // Demands deeply read-only parameter types, including types the project cannot change (`Uint8Array`, `Request`,
    // Effect data types, ESTree nodes); `house/readonly-types` checks the declarations the project owns instead.
    'typescript/prefer-readonly-parameter-types': 'off',
    // Requires `async` on Promise-returning functions, which `effecttsgo/async-function` bans; Promises appear only at
    // foreign boundaries.
    'typescript/promise-function-async': 'off',
    'typescript/return-await': ['error', 'always'],
    // The three string fixers break what `vp lint --fix` rewrites: a module that imports Effect's `String` reaches the
    // global one as `String.String`, so the `String.raw` that `prefer-string-raw` inserts resolves to Effect's module,
    // and the two escape fixers rewrite `\x1b` inside a `String.String.raw` template, whose text is its raw spelling,
    // to `\x1B` and `\u001B`, changing the value.
    'unicorn/escape-case': 'off',
    'unicorn/import-style': 'off',
    'unicorn/max-nested-calls': 'off',
    'unicorn/no-array-callback-reference': 'off',
    // Recommends the `for…of` loop that `house/no-loops` bans, also for `Array.forEach` of `effect`.
    'unicorn/no-array-for-each': 'off',
    'unicorn/no-array-method-this-argument': 'off',
    // Flags the data-last `Array.reduce(initial, f)` of Effect as a native `.reduce`, which `house/prefer-pipe` asks
    // for once the folded data is a `pipe`, and advises the `for` loop that `house/no-loops` bans;
    // `effecttsgo/prefer-effect-array` reports the native `.reduce`.
    'unicorn/no-array-reduce': 'off',
    'unicorn/no-array-reverse': [
      'error',
      {
        allowExpressionStatement: false,
      },
    ],
    // Flags the data-last `Array.sort(order)` of Effect as a native `.sort`, which `house/prefer-pipe` asks for once
    // the sorted data is a `pipe`; `house/no-mutation` rejects the native `.sort()` and `.reverse()` calls.
    'unicorn/no-array-sort': 'off',
    'unicorn/no-await-expression-member': 'off',
    // See `unicorn/escape-case`.
    'unicorn/no-hex-escape': 'off',
    'unicorn/no-null': 'off',
    'unicorn/no-useless-undefined': [
      'error',
      {
        checkArguments: false,
      },
    ],
    'unicorn/number-literal-case': 'off',
    // Its fixer rewrites the initialiser of a `readonly string[]` constant into `new Set(…)` and keeps the declared
    // array type, so the type check fails after `lint --fix` (#1300); the project's constants are read-only arrays by
    // design.
    'unicorn/prefer-set-has': 'off',
    // Its fixer rewrites the copy `data.slice()` of a `Uint8Array` or any other typed array into `[...data]`, a
    // `number[]`, which a `File` or `Blob` constructor rejects, so the type check fails after `lint --fix` (#1418); a
    // rule without types cannot tell a typed array from an array. Copy an array with `Array.copy` of `effect` or
    // `[...items]`, a typed array with `data.slice()` or `new Uint8Array(data)`.
    'unicorn/prefer-spread': 'off',
    // See `unicorn/escape-case`.
    'unicorn/prefer-string-raw': 'off',
    // Reads every member named `catch` as a promise's, so it reports `Effect.catch(…)` in a pipe at module top level;
    // `house/prefer-top-level-await` reports the same promise chains, async IIFEs and async calls, but no call on a
    // module of Effect.
    'unicorn/prefer-top-level-await': 'off',
    // Flags every `…Error()` call, including Effect's `Schema.TaggedError<X>()(…)` class heritage; TypeScript already
    // rejects calling a class without `new`.
    'unicorn/throw-new-error': 'off',
    // Chai's `assert.*` and the `@effect/vitest/utils` helpers (`assertSome`, `assertSuccess`, ...) are the suite's
    // assertions, with the helpers' `deepStrictEqual` (Node's, which compares an error's fields) for a constructed
    // failure; `expect*` and `assert*` also match `expectTypeOf` and `assertType`, which a type-only case asserts with.
    // The suites call their cases `it`, which `@effect/vitest` exports (with `it.effect` and `it.layer`) and `test`
    // does not mirror: the default (`test` outside a `describe`) rewrites a helper's `it.each` into a `test.each` the
    // module does not import, so the type check fails after `lint --fix` (#1596).
    'vitest/consistent-test-it': [
      'error',
      {
        fn: 'it',
        withinDescribe: 'it',
      },
    ],
    'vitest/expect-expect': [
      'error',
      {
        assertFunctionNames: ['assert', 'assert.*', 'assert*', 'deepStrictEqual', 'expect*'],
      },
    ],
    'vitest/no-importing-vitest-globals': 'off',
    'vitest/no-standalone-expect': [
      'error',
      {
        additionalTestBlockFunctions: ['it.effect', 'it.live', 'it.effect.each'],
      },
    ],
    'vitest/prefer-called-once': 'off',
    // A suite is titled with a string, even for a function it names (`describe('ffmpegInstallLocation', …)`):
    // `vitest/valid-title` rejects a function title and the `describe` of `@effect/vitest` does not type one, so this
    // rule would contradict both.
    'vitest/prefer-describe-function-title': 'off',
    'vitest/prefer-expect-assertions': 'off',
    'vitest/prefer-lowercase-title': 'off',
    'vitest/prefer-to-be-falsy': 'off',
    'vitest/prefer-to-be-truthy': 'off',
    'vitest/require-hook': 'off',
    'vitest/require-test-timeout': 'off',
  },
  settings: {
    perfectionist: {
      ignoreCase: true,
      order: 'asc',
      type: 'natural',
    },
  },
};
