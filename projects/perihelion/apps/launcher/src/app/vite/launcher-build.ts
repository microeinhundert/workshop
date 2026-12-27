import type { Config } from '@react-router/dev/config';
import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { Effect, Schema, Struct } from 'effect';
import type { UserConfig } from 'vite-plus';

import { sentryAddressesOfBuild } from '#src/app/lib/sentry-address-setting.ts';
import { stageSourceOfBuild } from '#src/app/lib/stage-source-setting.ts';

/**
 * The folder of the Launcher's app: the folder of this module's own folder.
 */
const APP_DIRECTORY = `${import.meta.dirname}/..`;

/**
 * Writes the variables a build carries as the text of an expression.
 */
const encodeVariables = Schema.encodeEffect(Schema.fromJsonString(Schema.Record(Schema.String, Schema.String)));

/**
 * The settings of the Launcher, where the Stage is downloaded from and where reports go, as the expression a build
 * writes into the main program.
 */
const settingsText = Effect.gen(function* () {
  const stageSource = yield* stageSourceOfBuild;
  const sentryAddresses = yield* sentryAddressesOfBuild;

  return yield* encodeVariables(Struct.assign(stageSource, sentryAddresses));
});

/**
 * The build of a Launcher: its page, and beside it the app's main program, given by the path of its module, as one
 * file that holds the routes and everything they need, so the routes and the program share their services. Only
 * Electron itself stays outside.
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
    plugins: [tailwindcss(), reactRouter()],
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
