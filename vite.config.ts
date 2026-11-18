import { defineConfig, type Plugin, type ViteUserConfig } from 'vite-plus';

import { compileFrontend } from './scripts/lib/compile-frontend.ts';
import { renderStudioAssetsModule, STUDIO_ASSETS_MODULE } from './scripts/lib/studio-assets.ts';

type LintOverride = NonNullable<NonNullable<ViteUserConfig['lint']>['overrides']>[number];

const GENERATED_PATHS = ['dist/**', 'worker/index.js'];
const PROJECT_ROOT = import.meta.dirname;
const RELATIVE_IMPORT_PATTERN = { group: ['./*', '../*'], message: 'Import through the @/ alias instead of a relative path.' };
const RESOLVED_STUDIO_ASSETS_MODULE = `\0${STUDIO_ASSETS_MODULE}`;
// Source layers from lowest to highest; a layer may import only itself and the layers before it.
const SOURCE_LAYERS = ['shared', 'features/connections', 'features/drafts', 'features/generations', 'features/results', 'app'];

/** Forbids each source layer from importing a layer above it. */
const createLayerBoundaries = (): LintOverride[] => {
  return SOURCE_LAYERS.map((layer, index) => {
    const higherLayers = SOURCE_LAYERS.slice(index + 1).map((higher) => {
      return `@/${higher}/**`;
    });
    const patterns = [RELATIVE_IMPORT_PATTERN];
    if (higherLayers.length > 0) {
      patterns.push({ group: higherLayers, message: `src/${layer} may not depend on a higher layer.` });
    }
    return { files: [`src/${layer}/**`], rules: { 'eslint/no-restricted-imports': ['error', { patterns }] } };
  });
};

/** Serves the compiled browser assets to tests that import the Worker from source. */
const studioAssets = (): Plugin => {
  return {
    load: async (id) => {
      if (id !== RESOLVED_STUDIO_ASSETS_MODULE) {
        return null;
      }
      return renderStudioAssetsModule(await compileFrontend(PROJECT_ROOT));
    },
    name: 'studio-assets',
    resolveId: (id) => {
      if (id !== STUDIO_ASSETS_MODULE) {
        return null;
      }
      return RESOLVED_STUDIO_ASSETS_MODULE;
    },
  };
};

export default defineConfig({
  fmt: {
    ignorePatterns: [...GENERATED_PATHS, 'package-lock.json'],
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
    ignorePatterns: GENERATED_PATHS,
    jsPlugins: ['eslint-plugin-perfectionist', './tooling/lint/studio-plugin.ts'],
    options: {
      typeAware: true,
      typeCheck: true,
    },
    overrides: [
      ...createLayerBoundaries(),
      {
        files: ['scripts/**', 'tooling/**', 'vite.config.ts'],
        rules: {
          'eslint/no-console': 'off',
          'eslint/no-restricted-imports': 'off',
          'import/no-default-export': 'off',
        },
      },
      {
        files: ['tests/**'],
        rules: {
          'eslint/no-restricted-imports': ['error', { patterns: [{ group: ['../*'], message: 'Import source modules through the @/ alias.' }] }],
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
        files: ['src/app/worker.ts', 'worker/index.d.ts'],
        rules: {
          'import/no-default-export': 'off',
        },
      },
    ],
    plugins: ['eslint', 'import', 'jsdoc', 'oxc', 'promise', 'typescript', 'unicorn', 'vitest'],
    rules: {
      'eslint/arrow-body-style': ['error', 'always'],
      'eslint/capitalized-comments': 'off',
      'eslint/class-methods-use-this': 'off',
      'eslint/complexity': ['error', 10],
      'eslint/func-names': 'off',
      'eslint/func-style': ['error', 'expression'],
      'eslint/id-length': ['error', { exceptions: ['_'], min: 2 }],
      'eslint/init-declarations': 'off',
      'eslint/max-classes-per-file': 'off',
      'eslint/max-lines': 'off',
      'eslint/max-lines-per-function': 'off',
      'eslint/max-params': 'off',
      'eslint/max-statements': 'off',
      'eslint/new-cap': 'off',
      'eslint/no-await-in-loop': 'off',
      'eslint/no-bitwise': 'off',
      'eslint/no-continue': 'off',
      'eslint/no-magic-numbers': 'off',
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
      'jsdoc/require-param': 'off',
      'jsdoc/require-returns': 'off',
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
      'studio/no-return-ternary': 'error',
      'typescript/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      'typescript/explicit-function-return-type': 'off',
      'typescript/explicit-member-accessibility': 'off',
      'typescript/explicit-module-boundary-types': 'off',
      'typescript/no-invalid-void-type': 'off',
      'typescript/prefer-readonly-parameter-types': 'off',
      'typescript/return-await': ['error', 'always'],
      'unicorn/import-style': 'off',
      'unicorn/max-nested-calls': 'off',
      'unicorn/no-array-callback-reference': 'off',
      'unicorn/no-array-method-this-argument': 'off',
      'unicorn/no-await-expression-member': 'off',
      'unicorn/no-null': 'off',
      'unicorn/no-useless-undefined': ['error', { checkArguments: false }],
      'unicorn/number-literal-case': 'off',
      'vitest/no-importing-vitest-globals': 'off',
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
  plugins: [studioAssets()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    restoreMocks: true,
    unstubGlobals: true,
  },
});
