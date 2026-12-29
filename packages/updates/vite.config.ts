import { type Exemptions, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';
import { configDefaults } from 'vite-plus/test/config';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // Effect's `FileSystem` does not say how much room a disk has; Node's `statfs` does.
    files: ['src/shared/api/free-space.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:fs/promises'],
        },
      ],
    },
  },
  {
    // An archive of gigabytes is hashed piece by piece, where Effect's `Digest` takes all of its input at once.
    files: ['src/shared/api/file-digest.ts'],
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
    // A test moves the clock on only once the installation waits on it, and
    // `TestClock.stateUnsafe()` alone lists what waits. It is read inside `Effect.sync`.
    files: ['tests/helpers/update-states.ts'],
    rules: {
      'house/no-unsafe-effect-apis': 'off',
    },
  },
];

export default defineConfig(
  packageConfig({
    exemptions: PACKAGE_EXEMPTIONS,
    test: {
      // The model checks run in a task of their own, `test:models`.
      exclude: [...configDefaults.exclude, 'tests/**/*.model.test.ts'],
      // A case packs, signs and installs whole Versions with programs of the machine. That is work and no wait: half a
      // second alone, and seconds while a workspace-wide run loads the machine.
      testTimeout: 30_000,
    },
  }),
);
