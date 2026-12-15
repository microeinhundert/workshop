import { RESTRICTED_GLOBALS } from '@microeinhundert/oxlint-config/effect-replacements';
import { Array } from 'effect';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Site files where a house rule or an Effect replacement does not apply, each with its reason. The `*Unsafe` APIs of
 * `house/no-unsafe-effect-apis` throw instead of failing in the error channel, or act outside a runtime; an override
 * replaces the rule's options, so it lists exactly the APIs its own files use.
 */
export const SITE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The widget's error reporter is called synchronously, outside any Effect, and queues the failures it is handed
    // for the fiber that sends their reports.
    files: ['src/app/ui/widget-failure-watching.ts'],
    rules: {
      'house/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['Queue.offerAllUnsafe'],
        },
      ],
    },
  },
  {
    // The key form holds the BFL API key in a named password field, which its post needs without JavaScript, and the
    // kit's Form records every named field of a submit in its message log unredacted, so the key form stays a plain
    // form with `novalidate` whose own messages carry the key redacted.
    files: ['src/features/connections/ui/connection-key-form/connection-key-form.ts'],
    rules: {
      'house/prefer-kit-form': 'off',
    },
  },
  {
    // `cancelStream` is the one place that cancels a stream: it forks the cancel and never waits for it.
    files: ['src/shared/lib/cancelled-stream.ts'],
    rules: {
      'house/no-awaited-stream-cancel': 'off',
    },
  },
  {
    // The memo map the runtime and the Effect HTTP handlers share exists before either is built, and the Workers
    // runtime loads the Worker as the module's default export.
    files: ['src/app/worker.ts'],
    rules: {
      'house/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['Layer.makeMemoMapUnsafe'],
        },
      ],
      'import/no-default-export': 'off',
    },
  },
  {
    // The polling schedule turns a reading it already took from the clock into a DateTime without reading the clock
    // again; the stand-ins give their placeholder cards a fixed creation instant, with no clock to read, as the pending
    // favorite does for the times the Worker sets.
    files: [
      'src/features/generations/lib/generation-wait.ts',
      'src/features/snapshots/model/snapshot-pending-favorite.ts',
      'src/features/generations/ui/group-folders/group-folders-stand-in.ts',
      'src/features/results/ui/library-images/library-images-stand-in.ts',
      'src/features/results/ui/result-details/result-details-stand-in.ts',
      'src/pages/groups/group-page/group-page-stand-in.ts',
    ],
    rules: {
      'house/no-unsafe-effect-apis': [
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
      'house/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['HttpServerResponse.jsonUnsafe'],
        },
      ],
    },
  },
  {
    // Tests build fixtures at fixed instants, which reads no clock, and of sizes written as byte-size constants (see
    // the house rules).
    files: ['tests/**'],
    rules: {
      'house/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['ByteSize.toNumberUnsafe', 'DateTime.makeUnsafe'],
        },
      ],
    },
  },
  {
    // The test clock's `nowUnsafe` answers synchronously from the `Ref` the test owns.
    files: ['tests/app/lib/studio-service.polling-deadline.test.ts', 'tests/app/lib/studio-service.polling-window.test.ts'],
    rules: {
      'house/no-unsafe-effect-apis': [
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
      'house/no-unsafe-effect-apis': [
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
      'house/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['SecureRandom.randomBytesUnsafe'],
        },
      ],
    },
  },
  {
    // The window bridge's listener runs in the window's event dispatch, outside any fiber, and hands each message heard
    // to the stream's queue.
    files: ['src/shared/client/mcp-apps/mcp-apps-window-bridge.ts'],
    rules: {
      'house/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['Queue.offerUnsafe'],
        },
      ],
    },
  },
  {
    // The shifted clock implements the `Clock` interface, whose synchronous readings it answers from the underlying
    // clock's.
    files: ['src/app/dev-clock.ts'],
    rules: {
      'house/no-unsafe-effect-apis': [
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
      'house/no-unsafe-effect-apis': [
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
      'house/no-detached-effect-run': 'off',
    },
  },
  {
    // A build step's failure never crosses a wire, so its cause may encode.
    files: ['tooling/esbuild-failures.ts'],
    rules: {
      'house/no-encoded-failure-cause': 'off',
    },
  },
  {
    // The boot modules schedule the first paint, follow the page's lifecycle, hydrate the document and reload the page
    // when hydration cannot go on, before and beneath every component. The reload stays here and in no
    // `@microeinhundert/studio-ui` primitive: the primitives are components of the hydrated tree, which exists only
    // once hydration has succeeded, and `page-lifecycle.ts` and `first-paint.ts` need the page's events and frames in
    // the same place anyway.
    files: ['src/app/ui/first-paint.ts', 'src/app/ui/hydrate-entry.ts', 'src/app/ui/page-lifecycle.ts', 'src/app/ui/studio-hydrate.ts', 'src/app/ui/widget-entry.ts', 'src/shared/client/mcp-apps/mcp-apps-window-bridge.ts'],
    rules: {
      'house/no-dom-outside-primitives': 'off',
    },
  },
  {
    // `widget-theme.ts` is no boot module: it draws the theme's classes on the document root its caller, the widget
    // entry, passes in, and touches no global, event or frame. `hydration-mark.ts` likewise sets its attribute on the
    // document root the hydrate program passes in.
    files: ['src/app/ui/hydration-mark.ts', 'src/app/ui/widget-theme.ts'],
    rules: {
      'house/no-dom-outside-primitives': 'off',
    },
  },
  {
    // `widget-origin.ts` is no boot module: a pure reader that queries the `Document` its caller passes in for the
    // studio-origin meta, and touches no global, event or frame.
    files: ['src/app/ui/widget-origin.ts'],
    rules: {
      'house/no-dom-outside-primitives': 'off',
    },
  },
  {
    // Server rendering runs in Node here, where `EventTarget` accepts look-alike abort signals that workerd rejects.
    // The test makes Node as strict as workerd by patching the platform prototype; no seam of the code under test
    // reaches it, and the Workers pool of Vitest does not support this Vitest version.
    files: ['tests/app/http/studio-router.page-rendering.test.ts'],
    rules: {
      'house/no-vitest-spies': 'off',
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
      'house/no-detached-effect-run': 'off',
    },
  },
  {
    // The boundaries report every cause: the HTTP boundary of a request, answered with the opaque 500, and
    // `ignoreCauseLogged`, the one helper that logs and reports a cause before it drops it.
    files: ['src/app/http/effect-boundary.ts', 'src/shared/lib/logged-failures.ts'],
    rules: {
      'house/no-catch-cause': 'off',
    },
  },
  {
    // The one place a `Result` is lifted into an Effect: `domain` wraps `Effect.fromResult` in `Effect.suspend`. The
    // tests lift the `Result` of a model function they check as it is, beside the assertion.
    files: ['src/shared/lib/domain-effect.ts', 'tests/**'],
    rules: {
      'house/no-effect-from-result': 'off',
    },
  },
  {
    // The bounded readers are the one place a stream is held in memory, after a size check on every chunk. A test reads
    // the whole body of a stub it scripted itself.
    files: ['src/shared/api/byte-stream.ts', 'tests/**'],
    rules: {
      'house/no-unbounded-byte-buffer': 'off',
    },
  },
  {
    // The use cases of the Site's `lib/` are the only code that takes the request's Worker bindings: these two modules
    // open the D1 database and the R2 bucket from them, and the entry hands the record on as the `ConfigProvider`
    // every `Config` reads. Tests build the record they pass in, and the dev server's table of settings
    // (`tooling/vite/worker-settings.ts`) names the record's keys to bind them.
    files: ['src/app/worker.ts', 'src/app/request-database.ts', 'src/app/stored-user-data.ts', 'tests/**', 'tooling/vite/worker-settings.ts'],
    rules: {
      'house/no-worker-environment-import': 'off',
    },
  },
  {
    // The byte size label of code the browser loads: `effect/ByteSize` would add about 1.3 KB gzipped to the browser
    // bundle, so the label writes sizes with plain numbers, property-tested to give `ByteSize.format`'s text; the
    // stand-in of the result details the browser shows while they load holds a size of the browser bundle too.
    files: ['src/shared/lib/byte-size-label.ts', 'src/features/results/ui/result-details/result-details-stand-in.ts'],
    rules: {
      'house/no-byte-arithmetic': 'off',
    },
  },
  {
    // The root component holds the route in its Model and feeds route changes into its `update` with
    // `Router.subscription`; a page keys a `Subscription.make` on the prop that carries the route.
    files: ['src/app/ui/studio-app/studio-app.ts'],
    rules: {
      'house/router-subscription-in-root': 'off',
    },
  },
  {
    // The response headers of a download are a foreign shape that Studio only reads, and the built Worker's module is
    // a foreign shape that a test loads: both are absent or present as the other side sends them, so they may be
    // `undefined`.
    files: ['src/shared/api/bounded-download.ts', 'tests/app/worker.artifact.test.ts'],
    rules: {
      'house/no-schema-optional': 'off',
    },
  },
];
