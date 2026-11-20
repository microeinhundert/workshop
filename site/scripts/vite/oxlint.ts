import { strict as effectStrictPreset } from '@effect/tsgo/oxlint-presets';
import type { OxlintConfig } from 'vite-plus/lint';

import { EFFECT_REPLACEMENT_EXEMPTIONS, EFFECT_REPLACEMENT_RULES } from '#scripts/vite/effect-replacements.ts';
import { GENERATED_PATHS, VENDORED_PATHS } from '#scripts/vite/project-paths.ts';

/**
 * Import pattern that bans relative paths in favor of the `@/` alias.
 */
const RELATIVE_IMPORT_PATTERN = { group: ['./*', '../*'], message: 'Import through the @/ alias instead of a relative path.' };

/**
 * The Studio's Oxlint configuration: every category as an error, Effect's strict preset, the Studio's house rules, and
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
  ignorePatterns: [...GENERATED_PATHS, ...VENDORED_PATHS],
  jsPlugins: ['eslint-plugin-perfectionist', './tooling/lint/studio-plugin.ts'],
  options: {
    reportUnusedDisableDirectives: 'error',
    typeAware: true,
    typeCheck: true,
  },
  overrides: [
    ...EFFECT_REPLACEMENT_EXEMPTIONS,
    {
      files: ['scripts/**', 'tooling/**', 'vite.config.ts'],
      rules: {
        'eslint/no-console': 'off',
        'eslint/no-restricted-imports': 'off',
        'import/no-default-export': 'off',
      },
    },
    {
      files: ['tests/**/*.test.ts'],
      rules: {
        // A suite groups its cases in one describe callback; each case stays bounded by complexity and depth.
        'eslint/max-lines-per-function': 'off',
        // describe and it add two structural levels; each case keeps the general limit of three.
        'eslint/max-nested-callbacks': ['error', 5],
        'eslint/max-statements': 'off',
      },
    },
    {
      files: ['tests/**'],
      rules: {
        'eslint/no-restricted-imports': [
          'error',
          {
            paths: [
              { importNames: ['expect'], message: "Assert with @effect/vitest's assert and the @effect/vitest/utils helpers.", name: '@effect/vitest' },
              { message: 'Import test APIs from @effect/vitest, which re-exports Vitest.', name: 'vite-plus/test' },
              { message: 'Import test APIs from @effect/vitest, which re-exports Vitest.', name: 'vitest' },
            ],
            patterns: [{ group: ['./*', '../**'], message: 'Import source through @/ and tests, scripts or tooling through #tests/, #scripts/ or #tooling/.' }],
          },
        ],
      },
    },
    {
      files: ['**/*.d.ts'],
      rules: {
        // Ambient module declarations have no imports or exports by design.
        'import/unambiguous': 'off',
      },
    },
    {
      files: ['src/app/worker.ts'],
      rules: {
        'import/no-default-export': 'off',
      },
    },
  ],
  plugins: ['eslint', 'import', 'jsdoc', 'jsx-a11y', 'oxc', 'promise', 'typescript', 'unicorn', 'vitest'],
  rules: {
    ...EFFECT_REPLACEMENT_RULES,
    // effect/http, effect/rpc and effect/ai are adopted deliberately and pinned exactly.
    'effecttsgo/api-stability-leak': 'off',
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
    // `x` and `y` are the coordinate names image APIs use, such as purejsimage's crop offsets.
    'eslint/id-length': ['error', { exceptions: ['_', 'x', 'y'], min: 2 }],
    'eslint/init-declarations': 'off',
    'eslint/max-classes-per-file': 'off',
    'eslint/max-depth': ['error', 2],
    'eslint/max-lines': ['error', { max: 250, skipBlankLines: true, skipComments: true }],
    'eslint/max-lines-per-function': ['error', { max: 30, skipBlankLines: true, skipComments: true }],
    'eslint/max-nested-callbacks': ['error', 3],
    'eslint/max-params': ['error', 3],
    'eslint/max-statements': ['error', 10],
    'eslint/new-cap': 'off',
    'eslint/no-await-in-loop': 'off',
    'eslint/no-bitwise': 'off',
    'eslint/no-continue': 'off',
    'eslint/no-magic-numbers': 'off',
    'eslint/no-param-reassign': ['error', { props: true }],
    'eslint/no-plusplus': 'off',
    'eslint/no-restricted-imports': ['error', { patterns: [RELATIVE_IMPORT_PATTERN] }],
    'eslint/no-ternary': 'off',
    'eslint/no-undefined': 'off',
    'eslint/no-underscore-dangle': 'off',
    'eslint/no-use-before-define': ['error', { classes: true, functions: true, variables: true }],
    'eslint/no-void': ['error', { allowAsStatement: true }],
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
    'jsdoc/check-tag-names': ['error', { definedTags: ['effect-leakable-service'] }],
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
    'perfectionist/sort-exports': 'error',
    'perfectionist/sort-heritage-clauses': 'error',
    'perfectionist/sort-import-attributes': 'error',
    'perfectionist/sort-interfaces': 'error',
    'perfectionist/sort-intersection-types': 'error',
    'perfectionist/sort-jsx-props': 'error',
    'perfectionist/sort-named-exports': 'error',
    'perfectionist/sort-named-imports': 'error',
    'perfectionist/sort-object-types': 'error',
    'perfectionist/sort-objects': 'error',
    'perfectionist/sort-switch-case': 'error',
    'perfectionist/sort-union-types': 'error',
    'perfectionist/sort-variable-declarations': 'error',
    'promise/avoid-new': 'off',
    // Read Effect's `Effect.catch(effect, f)` as a Promise `.catch` call; Promises appear only at foreign boundaries and `await` is banned by `effecttsgo/async-function`.
    'promise/prefer-await-to-then': 'off',
    'promise/valid-params': 'off',
    'studio/hexagonal-architecture': 'error',
    'studio/no-array-filter-map': 'error',
    'studio/no-chained-type-assertions': 'error',
    'studio/no-conditional-empty-object-spread': 'error',
    'studio/no-instanceof': 'error',
    'studio/no-known-value-widening': 'error',
    'studio/no-manual-effect-error-tag': 'error',
    'studio/no-manual-tag-comparison': 'error',
    'studio/no-manual-tagged-construction': 'error',
    'studio/no-module-mocking': 'error',
    'studio/no-mutation': 'error',
    'studio/no-object-parameters': 'error',
    'studio/no-reduce-accumulator-copy': 'error',
    'studio/no-reflect-apply': 'error',
    'studio/no-reflect-get': 'error',
    'studio/no-return-ternary': 'error',
    'studio/no-runtime-typeof': 'error',
    'studio/no-service-constructor-imports': 'error',
    'studio/no-shape-in-symbol-names': 'error',
    'studio/no-unknown-parameters': 'error',
    'studio/no-unknown-returns': 'error',
    'studio/no-unknown-type-aliases': 'error',
    'studio/no-unsafe-dictionary-type': 'error',
    'studio/no-widen-then-assert': 'error',
    'studio/prefer-effect-match': 'error',
    'studio/readonly-types': 'error',
    'studio/require-block-comments': 'error',
    'studio/require-readable-spacing': 'error',
    'studio/require-safety-comment-for-type-assertion': 'error',
    'typescript/array-type': ['error', { default: 'array', readonly: 'array' }],
    'typescript/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
    'typescript/explicit-function-return-type': 'off',
    'typescript/explicit-member-accessibility': 'off',
    'typescript/explicit-module-boundary-types': 'off',
    'typescript/no-invalid-void-type': 'off',
    'typescript/prefer-readonly-parameter-types': 'off',
    // Requires `async` on Promise-returning functions, which `effecttsgo/async-function` bans; Promises appear only at foreign boundaries.
    'typescript/promise-function-async': 'off',
    'typescript/return-await': ['error', 'always'],
    'unicorn/import-style': 'off',
    'unicorn/max-nested-calls': 'off',
    'unicorn/no-array-callback-reference': 'off',
    'unicorn/no-array-method-this-argument': 'off',
    'unicorn/no-array-reverse': ['error', { allowExpressionStatement: false }],
    'unicorn/no-array-sort': ['error', { allowExpressionStatement: false }],
    'unicorn/no-await-expression-member': 'off',
    'unicorn/no-null': 'off',
    'unicorn/no-useless-undefined': ['error', { checkArguments: false }],
    'unicorn/number-literal-case': 'off',
    // Flags every `…Error()` call, including Effect's `Schema.TaggedError<X>()(…)` class heritage; TypeScript already rejects calling a class without `new`.
    'unicorn/throw-new-error': 'off',
    // Chai's `assert.*` and the `@effect/vitest/utils` helpers (`assertSome`, `assertSuccess`, ...) are the suite's assertions.
    'vitest/expect-expect': ['error', { assertFunctionNames: ['assert', 'assert.*', 'assert*', 'expect*'] }],
    'vitest/no-importing-vitest-globals': 'off',
    'vitest/no-standalone-expect': ['error', { additionalTestBlockFunctions: ['it.effect', 'it.live', 'it.scoped', 'it.effect.each'] }],
    'vitest/prefer-called-once': 'off',
    'vitest/prefer-expect-assertions': 'off',
    'vitest/prefer-lowercase-title': 'off',
    'vitest/prefer-to-be-falsy': 'off',
    'vitest/prefer-to-be-truthy': 'off',
    'vitest/require-hook': 'off',
    'vitest/require-test-timeout': 'off',
  },
  settings: {
    perfectionist: { ignoreCase: true, order: 'asc', type: 'natural' },
  },
};
