import { cloudflare } from '@cloudflare/vite-plugin';
import { sites } from '@studio/sites-vite-plugin';
import { STUDIO_CSS, studioCssModules } from '@studio/vite-plugins/css-modules';
import { studioAssets } from '@studio/vite-plugins/studio-assets';
import { studioClock } from '@studio/vite-plugins/studio-clock';
import { studioDevTools } from '@studio/vite-plugins/studio-devtools';
import { Config, Effect, Option, Schema } from 'effect';
import { defineConfig } from 'vite-plus';

import hosting from './.openai/hosting.json' with { type: 'json' };
import { SITE_LINT } from './tooling/lint/oxlint.ts';

/**
 * The Worker as the hosting platform runs it: the source entry plus the bindings declared in `.openai/hosting.json`.
 * The R2 bucket and D1 database names only name the local bucket and database that `vp dev` persists under
 * `.wrangler/`.
 */
const WORKER = {
  compatibility_date: '2026-11-01',
  // Fires `request.signal` on a client disconnect, which interrupts the request's fiber, without the date's other defaults.
  compatibility_flags: ['enable_request_signal'],
  d1_databases: [
    {
      binding: hosting.d1,
      database_id: 'studio-local',
      database_name: 'studio-local',
    },
  ],
  main: './src/app/worker.ts',
  name: 'studio',
  r2_buckets: [
    {
      binding: hosting.r2,
      bucket_name: 'studio-local',
    },
  ],
};

/**
 * The browser entries the Worker embeds: the classes of the server-rendered document, whose entry brings the
 * document's styles into the page stylesheet, and the module that hydrates the pages Effect UI renders.
 */
const BROWSER_ENTRIES = {
  document: 'src/app/ui/document-styles.ts',
  hydrate: 'src/app/ui/hydrate-entry.ts',
};

/**
 * Whether Vitest loads this configuration, as its `VITEST` environment variable signals.
 */
const IS_VITEST = Config.String('VITEST').pipe(Config.option, Effect.runSync, Option.isSome);

/**
 * Whether `vp dev` runs the Effect UI DevTools (its overlay in the page and its MCP server for agents), as the
 * `STUDIO_DEVTOOLS` environment variable says, read as `Config.Boolean`: on when unset, off for `false` (as under browser
 * testing), `0`, `no`, `n` or `off`, and a value it does not read as a boolean fails the config.
 */
const DEVTOOLS = Config.Boolean('STUDIO_DEVTOOLS').pipe(Config.withDefault(true), Effect.runSync);

/**
 * The instant the Worker's clock starts at under `vp dev`, as the `STUDIO_CLOCK_START` environment variable gives it in
 * ISO 8601 (browser testing's capture and verify runs set it, so the dates they seed read the same on every day); none
 * when unset or under Vitest, for the real clock. A value that is not an instant fails the config.
 */
const CLOCK_START = IS_VITEST ? Option.none() : Config.schema(Schema.DateTimeUtcFromString, 'STUDIO_CLOCK_START').pipe(Config.option, Effect.runSync);

/**
 * Local runtime for `vp dev` and `vp build`: the Worker in workerd with emulated ChatGPT sign-in, built into `dist/server`
 * with the hosting manifest in `dist/.openai`. Vitest imports the Worker from source in Node instead, so it skips both.
 */
const SITE_PLUGINS = IS_VITEST
  ? []
  : [
      sites(),
      cloudflare({
        config: WORKER,
        inspectorPort: false,
        viteEnvironment: {
          name: 'server',
        },
      }),
    ];

export default defineConfig({
  build: {
    license: true,
  },
  css: STUDIO_CSS,
  environments: {
    // The Worker deploys as the one self-contained module `dist/server/index.js`. A dependency's dynamic import (such as
    // purejsimage's executor) is inlined instead of becoming a chunk beside it.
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
    studioCssModules(),
    studioAssets({
      entries: BROWSER_ENTRIES,
    }),
    studioClock({
      start: CLOCK_START,
    }),
    ...studioDevTools({
      enabled: DEVTOOLS && !IS_VITEST,
    }),
    ...SITE_PLUGINS,
  ],
  test: {
    // `npm run test:coverage` fails below 90% of the lines and of the branches of the package's src/, all of it.
    coverage: {
      include: ['src/**/*.ts'],
      provider: 'v8',
      thresholds: {
        branches: 90,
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
    // Oxlint's RuleTester reports every rule case through the global `describe` and `it`; suites still import them explicitly.
    globals: true,
    include: ['tests/**/*.test.ts'],
    // Test files of one worker share a module graph, so shared modules load once per worker, not once per file. A test
    // keeps its state in its own scope or resets it; nothing may rely on a fresh module per file (CONVENTIONS.md, "Tests").
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
