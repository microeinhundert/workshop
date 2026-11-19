import { cloudflare } from '@cloudflare/vite-plugin';
import { strict as effectStrictPreset } from '@effect/tsgo/oxlint-presets';
import { Config, Effect, Option } from 'effect';
import { defineConfig } from 'vite-plus';

import hosting from './.openai/hosting.json' with { type: 'json' };
import { STUDIO_CSS, studioCssModules } from './scripts/vite/css-modules.ts';
import { studioAssets } from './scripts/vite/studio-assets.ts';
import { sites } from './tooling/vite/sites/sites-vite-plugin.ts';

/**
 * Build outputs, local runtime state and the CSS module typings that are generated, never edited or checked by hand.
 */
const GENERATED_PATHS = ['dist/**', '.wrangler/**', 'src/**/*.module.css.d.ts'];

/**
 * Third-party files copied verbatim into the repository (the Sites Vite plugin, agent skills and rules) and the `.claude` symlink mirror of `.agents`; they keep their upstream form.
 */
const VENDORED_PATHS = [
  '.agents/VENDORED.md',
  '.agents/rules/**',
  '.agents/skills/cloudflare/**',
  '.agents/skills/effect-ts/**',
  '.agents/skills/install-anti-slop/**',
  '.agents/skills/remix/**',
  '.agents/skills/workers-best-practices/**',
  '.agents/skills/workers-development/**',
  '.agents/skills/wrangler/**',
  '.claude/**',
  'tooling/vite/sites/**',
];

/**
 * Import pattern that bans relative paths in favor of the `@/` alias.
 */
const RELATIVE_IMPORT_PATTERN = { group: ['./*', '../*'], message: 'Import through the @/ alias instead of a relative path.' };

/**
 * The Worker as the hosting platform runs it: the source entry plus the bindings declared in `.openai/hosting.json`.
 * The R2 bucket name only names the local bucket that `vp dev` persists under `.wrangler/`.
 */
const WORKER = {
  compatibility_date: '2026-11-01',
  main: './src/app/worker.ts',
  name: 'studio',
  r2_buckets: [{ binding: hosting.r2, bucket_name: 'studio-local' }],
};

/**
 * Whether Vitest loads this configuration, as its `VITEST` environment variable signals.
 */
const IS_VITEST = Option.isSome(Effect.runSync(Config.option(Config.String('VITEST'))));

/**
 * Local runtime for `vp dev` and `vp build`: the Worker in workerd with emulated ChatGPT sign-in, built into `dist/server`
 * with the hosting manifest in `dist/.openai`. Vitest imports the Worker from source in Node instead, so it skips both.
 */
const SITE_PLUGINS = IS_VITEST ? [] : [sites(), cloudflare({ config: WORKER, inspectorPort: false, viteEnvironment: { name: 'server' } })];

export default defineConfig({
  build: {
    license: true,
  },
  css: STUDIO_CSS,
  fmt: {
    ignorePatterns: [...GENERATED_PATHS, ...VENDORED_PATHS, 'package-lock.json'],
    printWidth: 220,
    singleQuote: true,
    sortImports: true,
    sortPackageJson: { sortScripts: true },
  },
  lint: {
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
    jsPlugins: [
      'eslint-plugin-perfectionist',
      './tooling/lint/studio-plugin.ts',
      { name: 'anti-slop', specifier: './tooling/lint/anti-slop/index.ts' },
      { name: 'anti-slop-effect', specifier: './tooling/lint/anti-slop/effect/index.ts' },
    ],
    options: {
      typeAware: true,
      typeCheck: true,
    },
    overrides: [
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
          'eslint/max-lines': 'off',
          'eslint/max-lines-per-function': 'off',
          // describe and it add two structural levels; each case keeps the general limit of three.
          'eslint/max-nested-callbacks': ['error', 5],
          'eslint/max-statements': 'off',
        },
      },
      {
        files: ['tests/**'],
        rules: {
          'eslint/no-restricted-imports': ['error', { patterns: [{ group: ['../**'], message: 'Import source through @/ and tests, scripts or tooling through #tests/, #scripts/ or #tooling/.' }] }],
          // Tests assert on untyped JSON wire responses.
          'typescript/no-explicit-any': 'off',
          'typescript/no-unsafe-argument': 'off',
          'typescript/no-unsafe-assignment': 'off',
          'typescript/no-unsafe-call': 'off',
          'typescript/no-unsafe-member-access': 'off',
          'typescript/no-unsafe-return': 'off',
          'typescript/no-unsafe-type-assertion': 'off',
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
    plugins: ['eslint', 'import', 'jsdoc', 'oxc', 'promise', 'typescript', 'unicorn', 'vitest'],
    rules: {
      'anti-slop-effect/no-manual-effect-error-tag': 'error',
      'anti-slop-effect/no-manual-tag-comparison': 'error',
      'anti-slop-effect/no-manual-tagged-construction': 'error',
      'anti-slop-effect/no-service-constructor-imports': 'error',
      'anti-slop-effect/prefer-effect-match': 'error',
      'anti-slop/no-array-filter-map': 'error',
      'anti-slop/no-chained-type-assertions': 'error',
      'anti-slop/no-conditional-empty-object-spread': 'error',
      'anti-slop/no-known-value-widening': 'error',
      'anti-slop/no-module-mocking': 'error',
      'anti-slop/no-object-parameters': 'error',
      'anti-slop/no-reduce-accumulator-copy': 'error',
      'anti-slop/no-reflect-apply': 'error',
      'anti-slop/no-reflect-get': 'error',
      'anti-slop/no-runtime-typeof': 'error',
      'anti-slop/no-shape-in-symbol-names': 'error',
      'anti-slop/no-unknown-parameters': 'error',
      'anti-slop/no-unknown-returns': 'error',
      'anti-slop/no-unknown-type-aliases': 'error',
      'anti-slop/no-unsafe-dictionary-type': 'error',
      'anti-slop/no-widen-then-assert': 'error',
      'anti-slop/require-readable-spacing': 'error',
      'anti-slop/require-safety-comment-for-type-assertion': 'error',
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
      'eslint/id-length': ['error', { exceptions: ['_'], min: 2 }],
      'eslint/init-declarations': 'off',
      'eslint/max-classes-per-file': 'off',
      'eslint/max-depth': ['error', 2],
      'eslint/max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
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
      'import/no-nodejs-modules': 'off',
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
      'studio/hexagonal-architecture': 'error',
      'studio/no-mutation': 'error',
      'studio/no-return-ternary': 'error',
      'studio/readonly-types': 'error',
      'studio/require-block-comments': 'error',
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
  },
  plugins: [studioCssModules(), studioAssets(), ...SITE_PLUGINS],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    // Components render with the scoped class names of the deployed build.
    css: { include: [/\.module\.css$/u], modules: { classNameStrategy: 'scoped' } },
    // Oxlint's RuleTester reports every rule case through the global `describe` and `it`; suites still import them explicitly.
    globals: true,
    include: ['tests/**/*.test.ts'],
    restoreMocks: true,
    unstubGlobals: true,
  },
});
