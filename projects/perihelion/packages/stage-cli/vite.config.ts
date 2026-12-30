import { type Exemptions, HOUSE_COVERAGE, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';
import { configDefaults } from 'vite-plus/test/config';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // An archive of hundreds of megabytes is hashed piece by piece,
    // where Effect's `Digest` takes all of its input at once.
    files: ['src/features/plugin/api/plugin-download.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:crypto'],
        },
      ],
    },
  },
  {
    // Which system this is, the one fact Effect offers no API for.
    files: ['src/shared/api/host-platform.ts'],
    rules: {
      'eslint/no-restricted-properties': 'off',
    },
  },
  {
    // How many threads and how much memory the machine has, which Effect offers no API for either.
    files: ['src/shared/api/host-capacity.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:os'],
        },
      ],
    },
  },
  {
    // The package is the command line that runs a stage in Unreal Engine.
    files: ['src/**'],
    rules: {
      'house/vendor-module-name': [
        'error',
        {
          subjects: ['unreal'],
        },
      ],
    },
  },
  {
    // Sentry's plugin lies on GitHub: the address of its archive is a part of its pin.
    files: ['src/features/plugin/model/sentry-plugin.ts'],
    rules: {
      'house/vendor-module-name': [
        'error',
        {
          subjects: ['github', 'unreal'],
        },
      ],
    },
  },
  {
    // Finds clang-tidy where Homebrew puts it, beside how it is run; it waits for its split (#3021).
    files: ['src/features/source-lint/api/clang-tidy.ts'],
    rules: {
      'house/vendor-module-name': 'off',
    },
  },
];

export default defineConfig(
  packageConfig({
    exemptions: PACKAGE_EXEMPTIONS,
    test: {
      // `src/app/cli.ts` only runs the command tree on Node's platform; the suites run the commands themselves.
      coverage: {
        ...HOUSE_COVERAGE,
        exclude: ['src/app/cli.ts'],
      },
      // The model checks run in a task of their own, `test:models`.
      exclude: [...configDefaults.exclude, 'tests/**/*.model.test.ts'],
    },
  }),
);
