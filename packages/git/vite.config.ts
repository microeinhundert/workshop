import { type Exemptions, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // This package is where git and `gh` are started: `working-copy.ts` and `github-cli.ts` make the commands every
    // other package runs through, and the suite of `hermeticGit` starts a git of its own as the code under test would.
    files: ['src/shared/lib/working-copy.ts', 'src/shared/lib/github-cli.ts', 'tests/helpers/hermetic-git.test.ts'],
    rules: {
      'house/no-raw-git-command': 'off',
    },
  },
  {
    // A git hook that runs the tests sets `GIT_DIR` in the test process's own environment; the test of `git` sets it
    // the same way, for its scope, to show the helper does not inherit it.
    files: ['tests/helpers/hermetic-git.test.ts'],
    rules: {
      'effecttsgo/process-env-in-effect': 'off',
      'eslint/no-restricted-properties': 'off',
      'house/no-mutation': 'off',
    },
  },
  {
    // A slug without a host means GitHub to npm and to a workflow's environment, so the reader of any host's slugs
    // names that one.
    files: ['src/shared/lib/repository-slug.ts'],
    rules: {
      'house/vendor-module-name': 'off',
    },
  },
];

export default defineConfig(
  packageConfig({
    exemptions: PACKAGE_EXEMPTIONS,
  }),
);
