import { strict as effectStrictPreset } from '@effect/tsgo/oxlint-presets';
import type { OxlintConfig } from 'vite-plus/lint';

import { EFFECT_REPLACEMENT_RULES } from '../shared/model/effect-replacements.ts';
import { FILE_EXEMPTIONS } from '../shared/model/file-exemptions.ts';
import { RELATIVE_IMPORT_GLOBS } from '../shared/model/relative-imports.ts';
import { checkWrapper } from './check-wrapper.ts';
import { HOUSE_RULE_EXEMPTIONS, HOUSE_RULES } from './house-rules.ts';

/**
 * Import pattern that bans relative paths in favor of the package's subpath imports (`#src/`, `#tests/`, and `#scripts/` or `#tooling/` for a package that has such a folder), which Node
 * resolves natively. The preset applies it to every package, so a package's configuration repeats none of it.
 */
export const RELATIVE_IMPORT_PATTERN = {
  group: RELATIVE_IMPORT_GLOBS,
  message: 'Import through #src/, #tests/, or #scripts/ or #tooling/ where the package defines them, instead of a relative path.',
};

checkWrapper();

/**
 * The Studio's Oxlint configuration: every stable category (all but `nursery`) as an error, Effect's strict preset, the Studio's house rules, and
 * the documented exemptions. Plugin paths resolve from the project root, where `vite.config.ts` lives.
 */
export const STUDIO_LINT: OxlintConfig = {
  categories: {
    correctness: 'error',
    pedantic: 'error',
    perf: 'error',
    restriction: 'error',
    style: 'error',
    suspicious: 'error',
  },
  // Effect's strict preset: the `effecttsgo` plugin with every Effect language-service rule as an error.
  extends: [effectStrictPreset],
  jsPlugins: ['eslint-plugin-perfectionist', '@studio/oxlint-config/plugin'],
  options: {
    reportUnusedDisableDirectives: 'error',
    typeAware: true,
    // The typecheck task reports the same compiler diagnostics for whole projects; lint keeps them so that linting
    // only the changed files, the gate run while working, still reports type errors (about 2 s of 11 s on the Site).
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
    // Effect UI marks its whole API experimental; it is adopted deliberately from a snapshot pinned by commit (ADR 0006).
    'effecttsgo/experimental-api-usage': 'off',
    // From the `style` preset: `Effect.forEach` and `Effect.all` name their concurrency, sequential included.
    'effecttsgo/missing-concurrency-option': 'error',
    // Data-first/data-last overloads (`Function.dual`) are for pipeable library modules; application operations are called directly.
    'effecttsgo/missing-pipeable-signature': 'off',
    // Contradicts the convention that every arrow function has a block body with an explicit return.
    'effecttsgo/unnecessary-arrow-block': 'off',
    'effecttsgo/unstable-api-usage': 'off',
    'eslint/arrow-body-style': ['error', 'always'],
    'eslint/capitalized-comments': 'off',
    'eslint/class-methods-use-this': 'off',
    'eslint/complexity': ['error', 10],
    'eslint/func-names': 'off',
    'eslint/func-style': ['error', 'expression'],
    // `x` and `y` are the coordinate names image APIs use, such as purejsimage's crop offsets; `h` and `$` are the view
    // helper and update builder Effect UI hands every view and update function.
    'eslint/id-length': [
      'error',
      {
        exceptions: ['$', '_', 'h', 'x', 'y'],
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
    // `effect/src/Schema.ts:3591-3599`) and the Studio's (`ui-schema-type-name`).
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
    // Effect's language service reads `@effect-leakable-service` on services that intentionally pass request-scoped requirements through.
    'jsdoc/check-tag-names': [
      'error',
      {
        definedTags: ['effect-leakable-service'],
      },
    ],
    'jsdoc/require-param': 'off',
    'jsdoc/require-returns': 'off',
    'oxc/no-accumulating-spread': 'error',
    'oxc/no-async-await': 'off',
    'oxc/no-optional-chaining': 'off',
    'oxc/no-rest-spread-properties': 'off',
    'perfectionist/sort-array-includes': 'error',
    'perfectionist/sort-classes': 'error',
    'perfectionist/sort-decorators': 'error',
    'perfectionist/sort-enums': 'error',
    'perfectionist/sort-export-attributes': 'error',
    // A re-export carries no documentation of its own, so a block comment above one heads the module or a group of
    // re-exports; as a partition it stays where it is, where the fix would otherwise move an entry's header comment down
    // with the first re-export it sorts.
    'perfectionist/sort-exports': [
      'error',
      {
        partitionByComment: {
          block: true,
        },
      },
    ],
    'perfectionist/sort-heritage-clauses': 'error',
    'perfectionist/sort-import-attributes': 'error',
    'perfectionist/sort-interfaces': 'error',
    'perfectionist/sort-intersection-types': 'error',
    'perfectionist/sort-named-exports': 'error',
    'perfectionist/sort-named-imports': 'error',
    'perfectionist/sort-object-types': 'error',
    'perfectionist/sort-objects': 'error',
    'perfectionist/sort-switch-case': 'error',
    'perfectionist/sort-union-types': 'error',
    'perfectionist/sort-variable-declarations': 'error',
    'promise/avoid-new': 'off',
    // Matches the parameter name `callback` or `cb` and calls of it, whatever the function is: an AST visitor, a stream
    // `pull` or an Effect handler is flagged as much as a Node-style callback, and no option scopes it. The codebase has
    // no Node-style callbacks (Promises appear only at foreign boundaries, which `effecttsgo/async-function` enforces).
    'promise/prefer-await-to-callbacks': 'off',
    // Read Effect's `Effect.catch(effect, f)` as a Promise `.catch` call; Promises appear only at foreign boundaries and `await` is banned by `effecttsgo/async-function`.
    'promise/prefer-await-to-then': 'off',
    'promise/valid-params': 'off',
    ...HOUSE_RULES,
    'typescript/array-type': [
      'error',
      {
        default: 'array',
        readonly: 'array',
      },
    ],
    // Prefers `Record<K, V>` to an index signature, which `studio/readonly-types` bans: the record type is mutable, so
    // `{ readonly [key: string]: V }` is the one way to write a readonly dictionary and the two rules would rewrite each other.
    'typescript/consistent-indexed-object-style': 'off',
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
    // `typescript/no-unsafe-assignment` and `typescript/no-unsafe-return` report; the annotation (`unreadable: number = 0`)
    // is the one lint-clean form, so a parameter's trivially inferrable type is allowed.
    'typescript/no-inferrable-types': [
      'error',
      {
        ignoreParameters: true,
      },
    ],
    'typescript/no-invalid-void-type': 'off',
    // Demands deeply read-only parameter types, including types the project cannot change (`Uint8Array`, `Request`, Effect
    // data types, ESTree nodes); `studio/readonly-types` checks the declarations the project owns instead.
    'typescript/prefer-readonly-parameter-types': 'off',
    // Requires `async` on Promise-returning functions, which `effecttsgo/async-function` bans; Promises appear only at foreign boundaries.
    'typescript/promise-function-async': 'off',
    'typescript/return-await': ['error', 'always'],
    // The three string fixers break what `vp lint --fix` rewrites: a module that imports Effect's `String` writes the
    // global one as `globalThis.String`, so the `String.raw` that `prefer-string-raw` inserts resolves to Effect's module,
    // and the two escape fixers rewrite `\x1b` inside a `globalThis.String.raw` template, whose text is its raw spelling,
    // to `\x1B` and `\u001B`, changing the value.
    'unicorn/escape-case': 'off',
    'unicorn/import-style': 'off',
    'unicorn/max-nested-calls': 'off',
    'unicorn/no-array-callback-reference': 'off',
    // Recommends the `for…of` loop that `studio/no-loops` bans, also for `Array.forEach` of `effect`.
    'unicorn/no-array-for-each': 'off',
    'unicorn/no-array-method-this-argument': 'off',
    // Flags the data-last `Array.reduce(initial, f)` of Effect as a native `.reduce`, which `studio/prefer-pipe` asks for
    // once the folded data is a `pipe`, and advises the `for` loop that `studio/no-loops` bans;
    // `effecttsgo/prefer-effect-array` reports the native `.reduce`.
    'unicorn/no-array-reduce': 'off',
    'unicorn/no-array-reverse': [
      'error',
      {
        allowExpressionStatement: false,
      },
    ],
    // Flags the data-last `Array.sort(order)` of Effect as a native `.sort`, which `studio/prefer-pipe` asks for once the
    // sorted data is a `pipe`; `studio/no-mutation` rejects the native `.sort()` and `.reverse()` calls.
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
    // See `unicorn/escape-case`.
    'unicorn/prefer-string-raw': 'off',
    // Flags every `…Error()` call, including Effect's `Schema.TaggedError<X>()(…)` class heritage; TypeScript already rejects calling a class without `new`.
    'unicorn/throw-new-error': 'off',
    // Chai's `assert.*` and the `@effect/vitest/utils` helpers (`assertSome`, `assertSuccess`, ...) are the suite's assertions;
    // `expect*` and `assert*` also match `expectTypeOf` and `assertType`, which a type-only case asserts with.
    'vitest/expect-expect': [
      'error',
      {
        assertFunctionNames: ['assert', 'assert.*', 'assert*', 'expect*'],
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
    // A suite is titled with a string, even for a function it names (`describe('ffmpegInstallLocation', …)`): `vitest/valid-title` rejects a function title and the `describe` of `@effect/vitest` does not type one, so this rule would contradict both.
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
