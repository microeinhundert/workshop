import { packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

export default defineConfig(
  packageConfig({
    exemptions: [
      {
        // Effect's layer of a server takes Node's own.
        files: ['src/shared/api/stage-file-server.ts'],
        rules: {
          'effecttsgo/node-builtin-import': 'off',
          'import/no-nodejs-modules': [
            'error',
            {
              allow: ['node:http'],
            },
          ],
        },
      },
      {
        // The sound of a Track is hashed piece by piece, where Effect's `Digest` takes all of its input at once.
        files: ['src/shared/api/content-hash.ts'],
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
    ],
  }),
);
