import { RESTRICTED_GLOBALS } from '@studio/oxlint-config/effect-replacements';
import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { Array } from 'effect';
import type { OxlintConfig } from 'vite-plus/lint';

import { GENERATED_PATHS } from '../vite/project-paths.ts';

/**
 * Site files where a house rule or an Effect replacement does not apply, each with its reason.
 */
const SITE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The boot modules schedule the first paint, follow the page's lifecycle and hydrate the document, before and
    // beneath every component.
    files: ['src/app/ui/first-paint.ts', 'src/app/ui/page-lifecycle.ts', 'src/app/ui/studio-hydrate.ts'],
    rules: {
      'studio/no-dom-outside-primitives': 'off',
    },
  },
  {
    // The forwarding contract test executes the shipped plugin snippet in an isolated Node context.
    // Effect has no JavaScript VM primitive; production Worker code never imports this test helper.
    files: ['tests/helpers/image-forwarding.ts'],
    rules: {
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:vm'],
        },
      ],
    },
  },
  {
    // Server rendering runs in Node here, where `EventTarget` accepts look-alike abort signals that workerd rejects.
    // The test makes Node as strict as workerd by patching the platform prototype; no seam of the code under test
    // reaches it, and the Workers pool of Vitest does not support this Vitest version.
    files: ['tests/app/http/studio-router.page-rendering.test.ts'],
    rules: {
      'studio/no-vitest-spies': 'off',
    },
  },
  {
    // The entry point hands the session storage getter to `loadHydrationChunk`, which reads it only inside
    // `Effect.try`; its test clears and fills the storage it reads, as a browser session would.
    files: ['src/app/ui/hydrate-entry.ts', 'tests/app/ui/hydration-chunk.test.ts'],
    rules: {
      'eslint/no-restricted-globals': [
        'error',
        ...Array.filter(RESTRICTED_GLOBALS, ({ name }) => {
          return name !== 'sessionStorage';
        }),
      ],
    },
  },
  {
    // The browser has no application runtime: these entry points start the page's effects.
    files: ['src/app/ui/hydrate-entry.ts', 'src/app/ui/page-lifecycle.ts'],
    rules: {
      'studio/no-detached-effect-run': 'off',
    },
  },
  {
    // The HTTP boundary reports every cause of a request and answers with the opaque 500.
    files: ['src/app/http/effect-boundary.ts'],
    rules: {
      'studio/no-catch-cause': 'off',
    },
  },
  {
    // The one place a `Result` is lifted into an Effect: `domain` wraps `Effect.fromResult` in `Effect.suspend`. The
    // tests lift the `Result` of a model function they check as it is, beside the assertion.
    files: ['src/shared/lib/domain-effect.ts', 'tests/**'],
    rules: {
      'studio/no-effect-from-result': 'off',
    },
  },
  {
    // The use cases of the Site's `lib/` are the only code that takes the request's Worker bindings: these two modules
    // open the D1 database and the R2 bucket from them, and the entry hands the record on as the `ConfigProvider`
    // every `Config` reads. Tests build the record they pass in.
    files: ['src/app/worker.ts', 'src/app/request-database.ts', 'src/app/stored-user-data.ts', 'tests/**'],
    rules: {
      'studio/no-worker-environment-import': 'off',
    },
  },
  {
    // The response headers of a download are a foreign shape that Studio only reads, and the built Worker's module is
    // a foreign shape that a test loads: both are absent or present as the other side sends them, so they may be
    // `undefined`.
    files: ['src/shared/api/bounded-download.ts', 'tests/app/worker.artifact.test.ts'],
    rules: {
      'studio/no-schema-optional': 'off',
    },
  },
  {
    // The Workers runtime loads the Worker as the module's default export.
    files: ['src/app/worker.ts'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
];

/**
 * The Site's Oxlint configuration: the Studio's shared preset, the Site's architecture rule (the `site` plugin in
 * `tooling/lint/`) and the Site's own exemptions. Generated files are not linted.
 */
export const SITE_LINT: OxlintConfig = {
  ...STUDIO_LINT,
  ignorePatterns: GENERATED_PATHS,
  jsPlugins: [...(STUDIO_LINT.jsPlugins ?? []), './tooling/lint/site-plugin.ts'],
  overrides: [...(STUDIO_LINT.overrides ?? []), ...SITE_EXEMPTIONS],
  rules: {
    ...STUDIO_LINT.rules,
    'site/hexagonal-architecture': 'error',
    // `libraryScene` renders the library page with `HtmlScene.make`, so its tests are scenes.
    'studio/effect-ui-test-file-kind': [
      'error',
      {
        sceneHelpers: ['libraryScene'],
      },
    ],
    // The Site lifts a `Result` with `domain(() => …)`, and no module reads configuration from the Worker's `env` record.
    'studio/no-effect-from-result': 'error',
    'studio/no-worker-environment-import': 'error',
    // `settleCall` lives in the Site (`src/shared/model/call-failure.ts`), so only the Site's commands can settle with it.
    'studio/require-settle-call': 'error',
    // A use case's `lib/*-service.ts` module exports exactly one service.
    'studio/single-service-module': 'error',
  },
};
