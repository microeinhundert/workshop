import { cloudflare } from '@cloudflare/vite-plugin';
import { sites } from '@studio/sites-vite-plugin';
import { STUDIO_CSS, studioCssModules } from '@studio/vite-plugins/css-modules';
import { studioAssets } from '@studio/vite-plugins/studio-assets';
import { Config, Effect, Option } from 'effect';
import { defineConfig } from 'vite-plus';

import hosting from './.openai/hosting.json' with { type: 'json' };
import { SITE_LINT } from './scripts/vite/oxlint.ts';

/**
 * The Worker as the hosting platform runs it: the source entry plus the bindings declared in `.openai/hosting.json`.
 * The R2 bucket and D1 database names only name the local bucket and database that `vp dev` persists under
 * `.wrangler/`.
 */
const WORKER = {
  compatibility_date: '2026-11-01',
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
 * The browser entries the Worker embeds: the boot loader, the hydrated components, the server-rendered document
 * shell, whose entry brings the styles of the components only the server renders into the page stylesheet, and the
 * module that hydrates the pages Effect UI renders.
 */
const BROWSER_ENTRIES = {
  boot: 'src/app/ui/entry.ts',
  document: 'src/shared/ui/studio-document.tsx',
  hydrate: 'src/app/ui/hydrate-entry.ts',
  studio: 'src/app/ui/client-components.ts',
};

/**
 * Whether Vitest loads this configuration, as its `VITEST` environment variable signals.
 */
const IS_VITEST = Option.isSome(Effect.runSync(Config.option(Config.String('VITEST'))));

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
  lint: SITE_LINT,
  plugins: [
    studioCssModules(),
    studioAssets({
      entries: BROWSER_ENTRIES,
    }),
    ...SITE_PLUGINS,
  ],
  test: {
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
    // happy-dom cannot parse the cascade layers of the styles Remix's UI kit inserts (the toasts' announcer).
    setupFiles: ['@studio/test-kit/css-layers.ts'],
    unstubGlobals: true,
  },
});
