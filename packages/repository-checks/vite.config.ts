import { type Exemptions, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // The package's entry names each constructor and the Checks the root configuration places once, so that the
    // configuration imports them from `@microeinhundert/repository-checks` instead of from deep paths, so it is a
    // barrel by design.
    files: ['src/app/repository-checks.ts'],
    rules: {
      'oxc/no-barrel-file': 'off',
    },
  },
  {
    // The Checks hold this one repository to its conventions, and it lives on GitHub: its workflows, its actions and
    // the anchors of its documents are GitHub's.
    files: ['src/**'],
    rules: {
      'house/vendor-module-name': [
        'error',
        {
          subjects: ['github'],
        },
      ],
    },
  },
];

export default defineConfig(
  packageConfig({
    exemptions: PACKAGE_EXEMPTIONS,
    test: {
      // Stops a direct run without workspace-checks' build with the build named, not with seven resolve errors.
      globalSetup: ['tests/helpers/workspace-checks-build.ts'],
      // Each Check's suite makes git repositories, which takes seconds while a workspace-wide run loads the machine.
      testTimeout: 30_000,
    },
  }),
);
