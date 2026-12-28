import { RESTRICTED_GLOBALS } from '@microeinhundert/oxlint-config/effect-replacements';
import { type Exemptions, HOUSE_COVERAGE, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { STORIES_EXEMPTIONS, storiesProject } from '@microeinhundert/storybook/vite';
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
  ...STORIES_EXEMPTIONS,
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
    // Only Node says who is signed in and what the machine is called, which no report may hold.
    files: ['src/features/reports/api/this-machine.ts'],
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
    // Effect's layers of a thread and of a server take Node's own of both.
    files: ['src/features/announcement/api/announcement-server.ts', 'src/features/announcement/api/voice-thread.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:http', 'node:worker_threads'],
        },
      ],
    },
  },
  {
    // The names are only known as the Launcher starts, and every character of them is escaped before it is looked for.
    files: ['src/features/reports/lib/clean-text.ts'],
    rules: {
      'house/no-unchecked-dynamic-regexp': 'off',
    },
  },
  {
    // A program that is started takes a whole environment, and `Config` lists none of the names it holds.
    files: ['src/shared/api/sentry-free-environment.ts'],
    rules: {
      'eslint/no-restricted-properties': 'off',
    },
  },
  {
    // Node tells only its own process of an error nobody caught.
    files: ['src/app/lib/open-launcher.ts'],
    rules: {
      'eslint/no-restricted-properties': 'off',
    },
  },
  {
    // The package names its layer `layer`, as the test's own runner does.
    files: ['tests/features/playback/api/unreal-stage-control.reports.test.ts'],
    rules: {
      'import/no-namespace': 'off',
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
    files: ['src/app/lib/electron-fuses.ts', 'src/app/lib/open-launcher.ts', 'src/app/package-main.ts', 'src/app/routes.ts', 'src/app/vite/launcher-build.ts'],
    rules: {
      'house/declared-dependencies': 'off',
    },
  },
  {
    // React Router's server build is a module, which its request handler takes whole.
    files: ['src/app/lib/open-launcher.ts', 'tests/served/main.ts'],
    rules: {
      'import/no-namespace': 'off',
    },
  },
  {
    // Vite reads the build's settings, the page tells of its errors, and React runs a component's effect and calls its
    // handlers, each outside any runtime.
    files: ['src/app/entry.client.tsx', 'src/app/vite/launcher-build.ts', 'src/pages/launcher-page/use-counted-seconds.ts', 'src/pages/launcher-page/use-held-moment.ts', 'src/pages/launcher-page/use-start.ts', 'src/shared/lib/use-pause.ts'],
    rules: {
      'house/no-detached-effect-run': 'off',
    },
  },
  {
    // React makes what a component keeps as it renders, before any runtime.
    files: ['src/pages/launcher-page/use-move-queue.ts'],
    rules: {
      'house/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['Semaphore.makeUnsafe'],
        },
      ],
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
    // The window is Electron's and no page's, and the page is React, which has no mounts of the UI kit: it takes over
    // the whole document, and a screen takes the focus as it appears.
    files: ['src/app/entry.client.tsx', 'src/app/lib/launcher-window.ts', 'src/pages/launcher-page/use-screen-focus.ts'],
    rules: {
      'house/no-dom-outside-primitives': 'off',
    },
  },
  {
    // The router of a story and its steps take promises, outside any runtime.
    files: ['.storybook/held-launcher.tsx', '.storybook/screens.tsx'],
    rules: {
      'house/no-detached-effect-run': 'off',
    },
  },
  {
    // What a token is worth, and how large something is, where and what lies there, only the page itself can say.
    files: ['.storybook/place-of-words.ts', '.storybook/timeline-hand.ts', '.storybook/token-worth.ts', '.storybook/use-measured.ts'],
    rules: {
      'house/no-dom-outside-primitives': 'off',
    },
  },
  {
    // A part of the design system brings its own styles, which have nothing to name: whoever renders it has them, on a
    // page and alone.
    files: ['src/shared/ui/*.tsx'],
    rules: {
      'import/no-unassigned-import': [
        'error',
        {
          allow: ['#src/shared/ui/*.css'],
        },
      ],
    },
  },
  {
    // Only Node's process says which system this is.
    files: ['tests/helpers/electron.ts'],
    rules: {
      'eslint/no-restricted-globals': ['error', ...restrictedGlobalsBut('process')],
    },
  },
  {
    // Only `createRequire` finds a package in a global setup, where Vitest does not support `import.meta.resolve`, and
    // from where another package asks for it.
    files: ['tests/files/one-library.test.ts', 'tests/helpers/electron.ts'],
    rules: {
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
    // Every route module exports its handler under the one name React Router reads, so the tests take each as a whole.
    files: ['tests/helpers/sent-forms.ts'],
    rules: {
      'import/no-namespace': 'off',
    },
  },
  {
    // Playwright sends these functions into the page and into Electron as their text, where no import exists.
    files: ['tests/helpers/in-electron.ts', 'tests/helpers/in-served-page.ts'],
    rules: PRE_EFFECT_MODULE_RULES,
  },
  {
    // The console of the page is what the test beside it reads.
    files: ['tests/helpers/in-served-page.ts'],
    rules: {
      'eslint/no-console': 'off',
    },
  },
  {
    // `NodeHttpServer` serves on the Node server it is handed, which only `node:http` makes.
    files: ['tests/served/main.ts'],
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
        // Only run in the thread of the voice, with the model: `real-voice.test.ts` runs them, where it is fetched.
        'src/app/voice-thread.ts',
        'src/features/announcement/api/phonon-model.ts',
        'src/features/announcement/lib/voice-program.ts',
        // Only a build reads the settings of a build and the table of the routes: the same test runs one.
        'src/app/vite/launcher-build.ts',
        'src/app/routes.ts',
        // React's hooks and what brings the page to life only run in a page, which the same test opens.
        'src/app/entry.client.tsx',
        'src/pages/**/use-*.ts',
      ],
    },
    env: {
      // As a developer's shell may have it: no test's Stage may inherit it.
      SENTRY_DSN: 'https://shell@sentry.test/9',
    },
    // The tests that open the Launcher ask for Electron's program, and those of the real voice for its files, once,
    // before the files load, and the former share its builds.
    globalSetup: ['tests/helpers/electron-probe.ts', 'tests/helpers/fetched-voice.ts', 'tests/helpers/served-builds.ts'],
    projects: [
      {
        extends: true,
        test: {
          name: 'launcher',
        },
      },
      storiesProject(import.meta.dirname),
    ],
  },
});

export default defineConfig(({ command }) => {
  // The tests and the lint read this file too, and neither builds the app.
  if (command !== 'build') {
    return CHECKS;
  }

  return Struct.assign(CHECKS, launcherBuild(`${import.meta.dirname}/src/app/main.ts`));
});
