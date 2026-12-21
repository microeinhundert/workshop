import { type Exemptions, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { Function } from 'effect';
import { defineConfig } from 'vite-plus';

/**
 * Only the two host entry points own an application runtime.
 */
const exemptions: Exemptions = [
  // Node's SQLite driver runs the production migration and D1 queries in memory.
  {
    files: ['tests/helpers/client.ts'],
    rules: {
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:sqlite'],
        },
      ],
    },
  },
  // Sites loads a default Worker export whose fetch method must return a Promise.
  {
    files: ['src/app/site.ts'],
    rules: {
      'house/no-detached-effect-run': 'off',
      'import/no-default-export': 'off',
    },
  },
  // The host adapter owns clipboard access and the parent frame message channel.
  {
    files: ['src/shared/api/host.ts'],
    rules: {
      'house/no-dom-outside-primitives': 'off',
    },
  },
  // The embedded browser starts the mount fiber once on page load.
  {
    files: ['src/app/browser.ts'],
    rules: {
      'house/no-detached-effect-run': 'off',
      'house/no-dom-outside-primitives': 'off',
    },
  },
];

export default defineConfig(({ mode }) => {
  if (mode !== 'browser') {
    return packageConfig({
      build: {
        lib: {
          entry: 'src/app/site.ts',
          fileName: Function.constant('index.js'),
          formats: ['es'],
        },
        outDir: 'dist/server',
        target: 'es2022',
      },
      exemptions,
    });
  }

  return packageConfig({
    build: {
      lib: {
        entry: 'src/app/browser.ts',
        fileName: Function.constant('browser.js'),
        formats: ['iife'],
        name: 'Dayroll',
      },
      outDir: 'dist/browser',
      target: 'es2022',
    },
    exemptions,
  });
});
