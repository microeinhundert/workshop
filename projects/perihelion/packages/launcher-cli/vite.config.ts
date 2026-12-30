import { type Exemptions, HOUSE_COVERAGE, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // Only Node finds a package from another folder than the module's own: the Launcher's, whose copy the app holds.
    files: ['src/features/voice/api/voice-package.ts', 'tests/helpers/launcher-electron.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:module', 'node:url'],
        },
      ],
    },
  },
  {
    // The machine a Version fits is the one Node names, which neither `Config` nor `effect/process` says.
    files: ['tests/helpers/packaged-stage.ts'],
    rules: {
      'eslint/no-restricted-properties': 'off',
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
    },
  }),
);
