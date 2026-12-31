import { taskVariables } from '@microeinhundert/effect-kit';
import type { Config } from '@react-router/dev/config';
import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { ConfigProvider, Effect, Schema, Struct } from 'effect';
import type { Plugin, UserConfig } from 'vite-plus';

import { sentryAddressOfBuild } from '#src/app/lib/sentry-address-setting.ts';
import { versionSourcesOfBuild } from '#src/app/lib/version-sources-setting.ts';
import { VOICE_PROGRAM } from '#src/app/lib/voice-place.ts';

/**
 * The folder of the Launcher's app: the folder of this module's own folder.
 */
const APP_DIRECTORY = `${import.meta.dirname}/..`;

/**
 * Writes the variables a build carries as the text of an expression.
 */
const encodeVariables = Schema.encodeEffect(Schema.fromJsonString(Schema.Record(Schema.String, Schema.String)));

/**
 * The settings of the Launcher, where the Stage and its own newer Versions are downloaded
 * from and where reports go, as the expression a build writes into the main program.
 */
const settingsText = Effect.gen(function* () {
  const versionSources = yield* versionSourcesOfBuild;
  const sentryAddress = yield* sentryAddressOfBuild;

  return yield* encodeVariables(Struct.assign(versionSources, sentryAddress));
}).pipe(Effect.provideServiceEffect(ConfigProvider.ConfigProvider, Effect.sync(taskVariables)));

/**
 * Builds the program of the voice's thread beside the app's main program, which starts it by its name.
 */
const voiceThread: Plugin = {
  applyToEnvironment: ({ name }) => {
    return name === 'ssr';
  },
  buildStart() {
    this.emitFile({
      fileName: VOICE_PROGRAM,
      id: `${APP_DIRECTORY}/voice-thread.ts`,
      type: 'chunk',
    });
  },
  name: 'launcher-voice-thread',
};

/**
 * The build of a Launcher: its page, and beside it the app's main program, given by the path of its module, which
 * holds the routes and everything they need, so the routes and the program share their services. The program of the
 * voice's thread is a file of its own, and what both use lies in `assets/`. Only Electron itself stays outside.
 */
export const launcherBuild = (main: string): UserConfig => {
  return {
    environments: {
      ssr: {
        build: {
          rolldownOptions: {
            input: main,
          },
        },
        define: {
          // Read here, so the page's own files never hold it.
          'import.meta.env.LAUNCHER_SETTINGS': Effect.runSync(settingsText),
          'process.env.NODE_ENV': '"production"',
        },
        resolve: {
          external: ['electron'],
          noExternal: true,
        },
      },
    },
    plugins: [tailwindcss(), reactRouter(), voiceThread],
  };
};

/**
 * How React Router builds a Launcher into a folder: its page in `client/`, the main program in `server/`.
 */
export const launcherRouterConfig = (buildDirectory: string): Config => {
  return {
    appDirectory: APP_DIRECTORY,
    buildDirectory,
    // The page has every route from its start, so it never asks for more of them.
    routeDiscovery: {
      mode: 'initial',
    },
    ssr: true,
  };
};
