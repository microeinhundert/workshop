import { HOUSE_COVERAGE, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { storiesProject } from '@microeinhundert/storybook/vite';
import { Struct } from 'effect';
import { defineConfig } from 'vite-plus';

import { launcherBuild } from '#src/app/vite/launcher-build.ts';

import { PACKAGE_EXEMPTIONS } from './tooling/lint/package-exemptions.ts';

/**
 * The checks of the package.
 */
const CHECKS = packageConfig({
  exemptions: PACKAGE_EXEMPTIONS,
  test: {
    coverage: {
      ...HOUSE_COVERAGE,
      exclude: [
        // Only runs inside Electron, and `package-command.ts` only calls its
        // packager: the test that opens the Launcher runs the first two.
        'src/app/main.ts',
        'src/app/lib/open-launcher.ts',
        'src/app/cli/package-command.ts',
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
