import { type Exemptions, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

/**
 * Where a rule of the house does not apply, each with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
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
    // The machine a release fits is the one Node names, which neither `Config` nor `effect/process` says.
    files: ['src/features/install/api/this-platform.ts'],
    rules: {
      'eslint/no-restricted-properties': 'off',
    },
  },
];

export default defineConfig(
  packageConfig({
    exemptions: PACKAGE_EXEMPTIONS,
  }),
);
