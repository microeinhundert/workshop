import { RESTRICTED_GLOBALS } from '@microeinhundert/oxlint-config/effect-replacements';
import { type Exemptions, HOUSE_COVERAGE, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { Array, Struct } from 'effect';
import { defineConfig } from 'vite-plus';

import { launcherBuild } from '#src/app/vite/launcher-build.ts';

/**
 * The restricted globals without the one a file may use.
 */
const restrictedGlobalsBut = (allowed: string) => {
  return Array.filter(RESTRICTED_GLOBALS, ({ name }) => {
    return name !== allowed;
  });
};

/**
 * Where a house rule does not apply in this package, with its reason.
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
  {
    // React Router takes a route's component, the route table and what answers a request for a page as a module's
    // default export.
    files: ['src/app/root.tsx', 'src/app/routes.ts', 'src/app/entry.server.tsx', 'src/pages/**/*-page.tsx'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
  {
    // React Router calls what answers a request for a page with four arguments and outside any runtime, so its nonce
    // comes from the platform's own random source.
    files: ['src/app/entry.server.tsx'],
    rules: {
      'effecttsgo/crypto-random-uuid': 'off',
      'eslint/max-params': ['error', 4],
      'eslint/no-restricted-globals': ['error', ...restrictedGlobalsBut('crypto')],
    },
  },
  {
    // The app people download holds its build and no package, so nothing is a dependency at run time: Electron is the
    // program that runs the build, and the rest makes the build and the app.
    files: ['src/app/lib/launcher-fuses.ts', 'src/app/lib/open-launcher.ts', 'src/app/package-main.ts', 'src/app/routes.ts', 'src/app/vite/launcher-build.ts'],
    rules: {
      'house/declared-dependencies': 'off',
    },
  },
  {
    // React Router's server build is a module, which its request handler takes whole.
    files: ['src/app/lib/open-launcher.ts'],
    rules: {
      'import/no-namespace': 'off',
    },
  },
  {
    // Vite reads the build's settings, and React runs a component's effect and calls its handlers, each outside any
    // runtime.
    files: ['src/app/vite/launcher-build.ts', 'src/pages/launcher-page/use-counted-seconds.ts', 'src/pages/launcher-page/use-held-moment.ts'],
    rules: {
      'house/no-detached-effect-run': 'off',
    },
  },
  {
    // React renders at once, so the page reads the data its loader has just written without an Effect.
    files: ['src/pages/launcher-page/launcher-page.tsx'],
    rules: {
      'effecttsgo/schema-sync': 'off',
    },
  },
  {
    // The window is Electron's and no page's, and the page is React, which has no mounts of the UI kit: the title of a
    // screen takes the focus as it appears.
    files: ['src/app/lib/launcher-window.ts', 'src/pages/launcher-page/screen-panel.tsx'],
    rules: {
      'house/no-dom-outside-primitives': 'off',
    },
  },
  {
    // Vitest runs a global setup where `import.meta.resolve` is not supported, so Electron's package is found through
    // Node, and only Node's process says which system this is.
    files: ['tests/helpers/electron.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'eslint/no-restricted-globals': ['error', ...restrictedGlobalsBut('process')],
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:module'],
        },
      ],
    },
  },
  {
    // The build the tests write by hand has every field React Router's type of one asks for, a deprecated one too.
    files: ['tests/helpers/server-build.ts'],
    rules: {
      'typescript/no-deprecated': 'off',
    },
  },
  {
    // Every route module exports its handler under the one name React Router reads, so the test takes each as a whole.
    files: ['tests/files/launcher-routes.test.ts'],
    rules: {
      'import/no-namespace': 'off',
    },
  },
  {
    // Playwright sends these functions into the page and into Electron as their text, where no import exists.
    files: ['tests/helpers/in-electron.ts'],
    rules: PRE_EFFECT_MODULE_RULES,
  },
];

/**
 * The checks of the package.
 */
const CHECKS = packageConfig({
  exemptions: PACKAGE_EXEMPTIONS,
  test: {
    coverage: {
      ...HOUSE_COVERAGE,
      exclude: [
        // Only runs inside Electron, and `package-main.ts` only calls its packager: the test that opens the Launcher
        // runs the first two.
        'src/app/main.ts',
        'src/app/lib/open-launcher.ts',
        'src/app/package-main.ts',
        // Only a build reads the settings of a build and the table of the routes: the same test runs one.
        'src/app/vite/launcher-build.ts',
        'src/app/routes.ts',
        // React's hooks only run in a page, which the same test opens.
        'src/pages/**/use-*.ts',
      ],
    },
    // The test that opens the Launcher asks for Electron's program, once, before the files load.
    globalSetup: ['tests/helpers/electron-probe.ts'],
  },
});

export default defineConfig(({ command }) => {
  // The tests and the lint read this file too, and neither builds the app.
  if (command !== 'build') {
    return CHECKS;
  }

  return Struct.assign(CHECKS, launcherBuild(`${import.meta.dirname}/src/app/main.ts`));
});
