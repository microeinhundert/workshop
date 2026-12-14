import type { WorkerConfig } from '@cloudflare/vite-plugin';
import { NodeFileSystem, NodeStdio } from '@effect/platform-node';
import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { sitesVitePlugin } from '@microeinhundert/studio-sites-vite-plugin';
import { studioAssetsPlugin } from '@microeinhundert/studio-vite-plugins/studio-assets-plugin';
import { studioBuildPreset } from '@microeinhundert/studio-vite-plugins/studio-build-preset';
import { studioSentryRelay } from '@microeinhundert/studio-vite-plugins/studio-sentry-relay-plugin';
import { Array, Cause, Config, Effect, FileSystem, Layer, Option, Schema, Stdio, String, Struct } from 'effect';
import { defineConfig, lazyPlugins, type Plugin } from 'vite-plus';
import { configDefaults } from 'vite-plus/test/config';

import hosting from './.openai/hosting.json' with { type: 'json' };
import { SITE_LINT } from './tooling/lint/oxlint.ts';
import { ArtifactSuiteUnbuilt } from './tooling/vite/artifact-suite-failures.ts';
import { BROWSER_ENTRIES, BROWSER_KEPT_OUT } from './tooling/vite/browser-bundle.ts';
import { PERSIST_STATE } from './tooling/vite/persist-state.ts';

/**
 * Every secret and setting of `Environment` (`src/app/worker-environment.ts`) as a secret binding, which the Cloudflare
 * plugin fills from `.dev.vars`, `.env` or the process environment and leaves out when none sets it.
 */
const WORKER_SECRETS: WorkerConfig['env'] = {
  CREDENTIAL_ENCRYPTION_KEY: {
    type: 'secret',
  },
  FLICKR_API_KEY: {
    type: 'secret',
  },
  FLICKR_KEY_USE_CONFIRMED: {
    type: 'secret',
  },
  MIGRATION_TOKEN: {
    type: 'secret',
  },
  OPENVERSE_CLIENT_ID: {
    type: 'secret',
  },
  OPENVERSE_CLIENT_SECRET: {
    type: 'secret',
  },
  SENTRY_DSN: {
    type: 'secret',
  },
  STUDIO_ORIGIN: {
    type: 'secret',
  },
  WIKIMEDIA_USER_AGENT: {
    type: 'secret',
  },
};

/**
 * The Worker as the hosting platform runs it: the source entry, the bindings declared in `.openai/hosting.json` and
 * {@link WORKER_SECRETS}. The R2 bucket and D1 database names only name the local bucket and database that `vp dev`
 * persists under `.cloudflare/state`.
 */
const WORKER: WorkerConfig = {
  compatibilityDate: '2026-11-01',
  // Fires `request.signal` on a client disconnect, which interrupts the request's fiber, without the date's other
  // defaults.
  compatibilityFlags: ['enable_request_signal'],
  entrypoint: './src/app/worker.ts',
  env: {
    [hosting.d1]: {
      id: 'studio-local',
      name: 'studio-local',
      type: 'd1',
    },
    [hosting.r2]: {
      name: 'studio-local',
      type: 'r2',
    },
    ...WORKER_SECRETS,
  },
  name: 'studio',
};

/**
 * The module that mounts the MCP Apps widget, which the Worker inlines into the HTML of the widget resource its MCP
 * server serves; it builds to a script and a stylesheet of its own, apart from the pages' bundle.
 */
const WIDGET_ENTRY = 'src/app/ui/widget-entry.ts';

/**
 * Whether Vitest loads this configuration, as its `VITEST` environment variable signals.
 */
const IS_VITEST = Config.String('VITEST').pipe(Config.option, Effect.runSync, Option.isSome);

/**
 * The suites that load the built Worker from `dist/server/index.js`: its behavior, and its size against the Workers
 * limit.
 */
const ARTIFACT_SUITES = ['tests/app/worker.artifact.test.ts', 'tests/app/worker.artifact-size.test.ts'];

/**
 * The part of the artifact suite's path that every command-line filter naming it holds: Vitest runs the files whose
 * path contains a filter, so the full path, the file name and `worker.artifact` all name it.
 */
const ARTIFACT_SUITE_NAME = 'worker.artifact';

/**
 * Whether the command line names the artifact suite: an argument holds its name.
 */
const artifactSuiteNamed = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;

  return Array.some(args, String.includes(ARTIFACT_SUITE_NAME));
});

/**
 * The suites a run leaves out. Without a build the artifact suite would fail on a fresh checkout or worktree, which
 * reads as a regression, so a run of the whole suite skips it and says how to run it (a run that names the suite fails
 * with that command instead); `npx turbo run test` and `test:artifact` build first.
 */
const UNBUILT_SUITES = IS_VITEST
  ? await Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const built = yield* fileSystem.exists(`${import.meta.dirname}/dist/server/index.js`);

      if (built) {
        return [];
      }

      // A run that names the suite asks for it, so it fails with the command that builds first instead of finding no
      // test files.
      const named = yield* artifactSuiteNamed;

      if (named) {
        return yield* ArtifactSuiteUnbuilt.make({
          message: `${Array.join(ARTIFACT_SUITES, ', ')} need dist/server/index.js: run npm run test:artifact (builds first), or npx turbo run build`,
        });
      }

      yield* Effect.logWarning('artifact_suite_skipped').pipe(
        Effect.annotateLogs({
          reason: 'dist/server/index.js is not built',
          run: 'npx turbo run build, or npx turbo run test:artifact to build and run the suite',
          suites: Array.join(ARTIFACT_SUITES, ', '),
        }),
      );

      return ARTIFACT_SUITES;
    }).pipe(Effect.provide(Layer.merge(NodeFileSystem.layer, NodeStdio.layer)), Effect.runPromise)
  : [];

/**
 * Whether `vp dev` runs the Effect UI DevTools (its overlay in the page and its MCP server for agents), as the
 * `STUDIO_DEVTOOLS` environment variable says, read as `Config.Boolean`: on when unset, off for `false` (as under
 * browser testing), `0`, `no`, `n` or `off`, and a value it does not read as a boolean fails the config.
 */
const DEVTOOLS = Config.Boolean('STUDIO_DEVTOOLS').pipe(Config.withDefault(true), Effect.runSync);

/**
 * How long a test may take, in milliseconds: 30 s in the coverage run, whose instrumented source runs slower, and 15 s
 * in every other run. Under the root `npm run check`, which runs every package's tasks at once, cases that take about a
 * second alone took past Vitest's default of 5 s, a different one each run (#1164).
 */
const TEST_TIMEOUT = COVERAGE ? 30_000 : 15_000;

/**
 * The instant the Worker's clock starts at under `vp dev`, as the `STUDIO_CLOCK_START` environment variable gives it in
 * ISO 8601 (browser testing's capture and verify runs set it, so the dates they seed read the same on every day); none
 * when unset or under Vitest, for the real clock. A value that is not an instant fails the config.
 */
const CLOCK_START = IS_VITEST ? Option.none() : Config.schema(Schema.DateTimeUtcFromString, 'STUDIO_CLOCK_START').pipe(Config.option, Effect.runSync);

/**
 * Where `vp dev` keeps its local R2 bucket and D1 database, as `PERSIST_STATE` reads it from `STUDIO_STATE_FOLDER`.
 */
const STATE_FOLDER = Effect.runSync(PERSIST_STATE);

/**
 * Builds the Worker into `dist/server`, where the Sites hosting platform reads it, instead of the Build Output folder
 * `.cloudflare/output/` that the Cloudflare plugin sets for its own deploys. It runs after the plugin's own `post`
 * hook, since it follows it in the plugin list; every other environment keeps its configuration.
 */
const SITES_WORKER_OUTPUT: Plugin = {
  configEnvironment: {
    handler: (name) => {
      if (name !== 'server') {
        return {};
      }

      return {
        build: {
          outDir: 'dist/server',
        },
      };
    },
    order: 'post',
  },
  name: 'studio:sites-worker-output',
};

/**
 * The relay that carries the Worker's Sentry envelopes under `vp dev` behind an HTTPS proxy, which workerd's `fetch`
 * ignores: while it runs, its `SENTRY_DSN` text binding replaces the Worker's secret one.
 */
const SENTRY_RELAY = studioSentryRelay();

/**
 * {@link WORKER} with the bindings of {@link SENTRY_RELAY}, read once the relay's config hook has run.
 */
const relayedWorker = (): WorkerConfig => {
  return {
    ...WORKER,
    env: Struct.assign(WORKER.env ?? {}, SENTRY_RELAY.workerBindings()),
  };
};

/**
 * Local runtime for `vp dev` and `vp build`: the Worker in workerd with emulated ChatGPT sign-in, built into
 * `dist/server` with the hosting manifest in `dist/.openai`. Vitest imports the Worker from source in Node instead, so
 * it skips both. `lazyPlugins` also skips them when a command loads this file only to read its configuration
 * (`vp lint`, `vp fmt`, `vp check`, `vp run` and editor tooling), and the plugin is imported inside its factory because
 * importing `@cloudflare/vite-plugin` loads Wrangler, which warns where a proxy is set.
 */
const SITE_PLUGINS = IS_VITEST
  ? []
  : lazyPlugins(() => {
      return Effect.gen(function* () {
        const { cloudflare } = yield* Effect.tryPromise({
          catch: Cause.die,
          try: () => {
            return import('@cloudflare/vite-plugin');
          },
        }).pipe(Effect.catch(Effect.failCause));

        return [
          ...sitesVitePlugin(),
          SENTRY_RELAY.plugin,
          cloudflare({
            config: (loaded) => {
              return {
                ...loaded,
                worker: relayedWorker(),
              };
            },
            inspectorPort: false,
            persistState: STATE_FOLDER,
            viteEnvironment: {
              name: 'server',
            },
          }),
          SITES_WORKER_OUTPUT,
        ];
      }).pipe(Effect.runPromise);
    });

/**
 * The CSS options and the plugins every Studio build shares, with the Worker's clock and DevTools.
 */
const STUDIO_BUILD = studioBuildPreset({
  clock: {
    start: CLOCK_START,
  },
  devTools: {
    enabled: DEVTOOLS && !IS_VITEST,
  },
});

export default defineConfig({
  build: {
    license: true,
  },
  css: STUDIO_BUILD.css,
  environments: {
    // The Worker deploys as the one self-contained module `dist/server/index.js`. A dependency's dynamic import (such
    // as purejsimage's executor) is inlined instead of becoming a chunk beside it.
    server: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: false,
          },
        },
      },
    },
  },
  lint: SITE_LINT,
  plugins: [
    ...STUDIO_BUILD.plugins,
    studioAssetsPlugin({
      entries: BROWSER_ENTRIES,
      keptOut: BROWSER_KEPT_OUT,
      widget: WIDGET_ENTRY,
    }),
    SITE_PLUGINS,
  ],
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/, all of
    // it. Istanbul, unlike the workspace's usual V8 provider: V8's block coverage counts every block of every script
    // the process runs, so Effect's runtime and purejsimage's pure-JS codecs, where the Site's suites spend most of
    // their time, ran 3 to 8 times slower and the whole run took twice the plain one. Istanbul instruments only the
    // included source and measures the same percentages to within a tenth (issue #954).
    coverage: {
      enabled: COVERAGE,
      include: ['src/**/*.ts'],
      provider: 'istanbul',
      // A failing suite still prints the coverage table and the thresholds it misses, so one run shows both.
      reportOnFailure: true,
      thresholds: {
        branches: 90,
        functions: 90,
        lines: 90,
      },
    },
    // Components render with the scoped class names of the deployed build.
    css: {
      include: [/\.module\.css$/u],
      modules: {
        classNameStrategy: 'scoped',
      },
    },
    // Oxlint's RuleTester reports every rule case through the global `describe` and `it`; suites still import them
    // explicitly. The artifact suite is the only one that needs a build; see UNBUILT_SUITES. The model checks run in
    // `npm run test:models` (`model-checks.config.ts`).
    exclude: [...configDefaults.exclude, ...UNBUILT_SUITES, 'tests/**/*.model.test.ts'],
    // Vitest's module cache keys a module by its own text, a virtual one by the text it loads, so it stays on: no
    // module here is compiled from other files' text, the one generated module (`studio:assets`) is virtual and keyed
    // by the bundle it loads, and Vitest itself skips a module with a glob import (docs/conventions.md#tests).
    fsModuleCache: true,
    globals: true,
    include: ['tests/**/*.test.ts'],
    // Test files of one worker share a module graph, so shared modules load once per worker, not once per file. A test
    // keeps its state in its own scope or resets it; nothing may rely on a fresh module per file
    // (docs/conventions.md#tests).
    isolate: false,
    // The switches of the test run, which tests read through `tests/helpers/test-run.ts`.
    provide: {
      coverage: COVERAGE,
    },
    restoreMocks: true,
    testTimeout: TEST_TIMEOUT,
    unstubGlobals: true,
  },
});
