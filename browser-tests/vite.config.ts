import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

import { STUDIO_LINT } from '../site/scripts/vite/oxlint.ts';

/**
 * Import pattern that bans relative paths in favor of the package's subpath imports, which Node resolves natively.
 */
const RELATIVE_IMPORT_PATTERN = { group: ['./*', '../*'], message: 'Import through #src/ or #tests/ instead of a relative path.' };

/**
 * Where a house rule or an Effect replacement does not apply in this package, each with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The CLI is local tooling like the Site's `scripts/`: it has no application runtime and its failures cross no wire.
    files: ['src/**'],
    rules: {
      'studio/no-detached-effect-run': 'off',
      'studio/no-effect-promise': 'off',
      'studio/no-encoded-failure-cause': 'off',
    },
  },
  {
    // Vite and the Site's `vp dev` load these files before any subpath import resolves, and Vite takes a default export.
    files: ['vite.config.ts', 'src/site/site-overlay.config.ts'],
    rules: {
      'eslint/no-restricted-imports': 'off',
      'import/no-default-export': 'off',
    },
  },
  {
    // Effect's Node HTTP server takes the `createServer` of `node:http`.
    files: ['src/site/stand-in-server.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'import/no-nodejs-modules': ['error', { allow: ['node:http'] }],
    },
  },
  {
    // The redirecting `fetch` runs inside workerd, loaded by the Site's dev server from outside the Site's dependency
    // graph, so it imports nothing and uses the platform's own string and array methods.
    files: ['src/site/outbound-redirects.ts'],
    rules: {
      'effecttsgo/prefer-effect-array': 'off',
      'effecttsgo/prefer-effect-string': 'off',
    },
  },
];

/**
 * The Site's lint configuration for this package: the same categories, presets and house rules, loaded from the Site,
 * with this package's import alias and exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...STUDIO_LINT,
  ignorePatterns: [],
  jsPlugins: ['eslint-plugin-perfectionist', '../site/tooling/lint/studio-plugin.ts'],
  overrides: [...(STUDIO_LINT.overrides ?? []), ...PACKAGE_EXEMPTIONS],
  rules: {
    ...STUDIO_LINT.rules,
    'eslint/no-restricted-imports': ['error', { patterns: [RELATIVE_IMPORT_PATTERN] }],
  },
};

export default defineConfig({
  fmt: {
    ignorePatterns: ['package-lock.json'],
    printWidth: 220,
    singleQuote: true,
    sortImports: true,
    sortPackageJson: { sortScripts: true },
  },
  lint: PACKAGE_LINT,
  test: {
    globals: true,
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
