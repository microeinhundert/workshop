import { type Exemptions, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // Turborepo and Vitest colour their log for a terminal; Node's own function removes the control characters, which
    // Effect has no counterpart of.
    files: ['src/features/check-log/model/failed-tests.ts'],
    rules: {
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:util'],
        },
      ],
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
  {
    // The repository's agents run in Claude Code, so the agents its documents may name are the ones Claude Code brings
    // beside the repository's own.
    files: ['src/features/agents/lib/agent-names-constructor.ts'],
    rules: {
      'house/vendor-module-name': [
        'error',
        {
          subjects: ['anthropic'],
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
