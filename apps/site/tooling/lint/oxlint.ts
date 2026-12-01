import { RESTRICTED_GLOBALS } from '@studio/oxlint-config/effect-replacements';
import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { Array } from 'effect';
import type { OxlintConfig } from 'vite-plus/lint';

import { GENERATED_PATHS } from '../vite/project-paths.ts';

/**
 * Site files where a house rule or an Effect replacement does not apply, each with its reason. The `*Unsafe` APIs of
 * `studio/no-unsafe-effect-apis` throw instead of failing in the error channel, or act outside a runtime; an override
 * replaces the rule's options, so it lists exactly the APIs its own files use.
 */
const SITE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The key form holds the BFL API key in a named password field, which its post needs without JavaScript, and the
    // kit's Form records every named field of a submit in its message log unredacted, so the key form stays a plain
    // form with `novalidate` whose own messages carry the key redacted.
    files: ['src/features/connections/ui/connection-key-form/connection-key-form.ts'],
    rules: {
      'studio/prefer-kit-form': 'off',
    },
  },
  {
    // `cancelStream` is the one place that cancels a stream: it forks the cancel and never waits for it.
    files: ['src/shared/lib/cancelled-stream.ts'],
    rules: {
      'studio/no-awaited-stream-cancel': 'off',
    },
  },
  {
    // The memo map the runtime and the Effect HTTP handlers share exists before either is built, and the Workers runtime
    // loads the Worker as the module's default export.
    files: ['src/app/worker.ts'],
    rules: {
      'import/no-default-export': 'off',
      'studio/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['Layer.makeMemoMapUnsafe'],
        },
      ],
    },
  },
  {
    // The polling schedule turns a reading it already took from the clock into a DateTime without reading the clock
    // again; the stand-ins give their placeholder cards a fixed creation instant, with no clock to read, as the pending favorite
    // does for the times the Worker sets.
    files: [
      'src/features/generations/lib/generation-wait.ts',
      'src/features/snapshots/model/snapshot-pending-favorite.ts',
      'src/features/generations/ui/group-folders/group-folders-stand-in.ts',
      'src/features/results/ui/library-images/library-images-stand-in.ts',
      'src/pages/groups/group-page/group-page-stand-in.ts',
    ],
    rules: {
      'studio/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['DateTime.makeUnsafe'],
        },
      ],
    },
  },
  {
    // Error bodies are acyclic data without BigInts, which JSON always serializes.
    files: ['src/app/http/error-responses.ts'],
    rules: {
      'studio/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['HttpServerResponse.jsonUnsafe'],
        },
      ],
    },
  },
  {
    // Tests build fixtures at fixed instants, which reads no clock.
    files: ['tests/**'],
    rules: {
      'studio/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['DateTime.makeUnsafe'],
        },
      ],
    },
  },
  {
    // The test clock's `nowUnsafe` answers synchronously from the `Ref` the test owns.
    files: ['tests/app/lib/studio-service.polling-deadline.test.ts', 'tests/app/lib/studio-service.polling-window.test.ts'],
    rules: {
      'studio/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['Ref.getUnsafe'],
        },
      ],
    },
  },
  {
    // A stream's `pull` callback is called by the platform outside any fiber, so it completes the test's `Deferred`
    // directly.
    files: ['tests/features/drafts/api/chat-image-source.lifecycle.test.ts'],
    rules: {
      'studio/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['Deferred.doneUnsafe'],
        },
      ],
    },
  },
  {
    // The tests' `SecureRandom` is the real bytes source, passed as the service's own implementation.
    files: ['tests/helpers/in-memory-ports.ts', 'tests/app/http/page-csp-policy.test.ts'],
    rules: {
      'studio/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['SecureRandom.randomBytesUnsafe'],
        },
      ],
    },
  },
  {
    // The window bridge's listener runs in the window's event dispatch, outside any fiber, and hands each message heard to the stream's queue.
    files: ['src/shared/client/mcp-apps/mcp-apps-window-bridge.ts'],
    rules: {
      'studio/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['Queue.offerUnsafe'],
        },
      ],
    },
  },
  {
    // The shifted clock implements the `Clock` interface, whose synchronous readings it answers from the underlying clock's.
    files: ['src/app/dev-clock.ts'],
    rules: {
      'studio/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['.currentTimeMillisUnsafe', '.currentTimeNanosUnsafe', '.monotonicTimeNanosUnsafe'],
        },
      ],
    },
  },
  {
    // The controlled clock implements the `Clock` interface's synchronous reading from the time the test owns.
    files: ['tests/helpers/controlled-clock.ts'],
    rules: {
      'studio/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['.nowUnsafe'],
        },
      ],
    },
  },
  {
    // The Vite configuration starts the build's effects itself, with no application runtime around it.
    files: ['vite.config.ts'],
    rules: {
      'studio/no-detached-effect-run': 'off',
    },
  },
  {
    // A build step's failure never crosses a wire, so its cause may encode.
    files: ['tooling/esbuild-failures.ts'],
    rules: {
      'studio/no-encoded-failure-cause': 'off',
    },
  },
  {
    // The boot modules schedule the first paint, follow the page's lifecycle, hydrate the document and reload the page
    // when hydration cannot go on, before and beneath every component. The reload stays here and in no `@studio/ui`
    // primitive: the primitives are components of the hydrated tree, which exists only once hydration has succeeded,
    // and `page-lifecycle.ts` and `first-paint.ts` need the page's events and frames in the same place anyway.
    files: ['src/app/ui/first-paint.ts', 'src/app/ui/hydrate-entry.ts', 'src/app/ui/page-lifecycle.ts', 'src/app/ui/studio-hydrate.ts', 'src/app/ui/widget-entry.ts', 'src/shared/client/mcp-apps/mcp-apps-window-bridge.ts'],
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
    files: ['src/app/ui/hydrate-entry.ts', 'src/app/ui/page-lifecycle.ts', 'src/app/ui/widget-entry.ts'],
    rules: {
      'studio/no-detached-effect-run': 'off',
    },
  },
  {
    // The boundaries report every cause: the HTTP boundary of a request, answered with the opaque 500, and
    // `ignoreCauseLogged`, the one helper that logs and reports a cause before it drops it.
    files: ['src/app/http/effect-boundary.ts', 'src/shared/lib/logged-failures.ts'],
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
    // The bounded readers are the one place a stream is held in memory, after a size check on every chunk. A test reads
    // the whole body of a stub it scripted itself.
    files: ['src/shared/api/byte-stream.ts', 'tests/**'],
    rules: {
      'studio/no-unbounded-byte-buffer': 'off',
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
    // The root component holds the route in its Model and feeds route changes into its `update` with `Router.subscription`;
    // a page keys a `Subscription.make` on the prop that carries the route.
    files: ['src/app/ui/studio-app/studio-app.ts'],
    rules: {
      'studio/router-subscription-in-root': 'off',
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
    // A command settles its call with `settleCall` (`src/shared/model/call-failure.ts`), never with `Effect.ignore`.
    'studio/no-silent-command-failure': 'error',
    // The Worker reads a body into memory only through the bounded readers of `src/shared/api/byte-stream.ts`.
    'studio/no-unbounded-byte-buffer': 'error',
    'studio/no-worker-environment-import': 'error',
    // `settleCall` lives in the Site (`src/shared/model/call-failure.ts`), so only the Site's commands can settle with it.
    'studio/require-settle-call': 'error',
    // Every statement of a per-user SQL adapter names `user_id`; one scoped elsewhere or global carries `studio-allow-unscoped-sql`.
    'studio/require-user-scoped-sql': 'error',
    // A use case's `lib/*-service.ts` module exports exactly one service.
    'studio/single-service-module': 'error',
  },
};
