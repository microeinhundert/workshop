import type { Config } from '@react-router/dev/config';
import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { Effect, Schema } from 'effect';
import type { UserConfig } from 'vite-plus';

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
 * Where the Stage is downloaded from, as the expression a build writes into the main program.
 */
const stageSourceText = Effect.gen(function* () {
  const built = yield* stageSourceOfBuild;

  return yield* encodeVariables(built);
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
          'import.meta.env.STAGE_SOURCE': Effect.runSync(stageSourceText),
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
