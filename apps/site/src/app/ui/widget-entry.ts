import { BrowserHost } from '@effect/ui/html';
import { Cause, Console, Effect, Layer, Option } from 'effect';

import { DOCUMENT_CLASSES } from '#src/app/ui/document-styles.ts';
import { WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import { pinnedOrigin } from '#src/app/ui/widget-origin.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import { STUDIO_ORIGIN_META } from '#src/shared/model/studio-origin.ts';

/**
 * Logged when the widget could not start or stopped running, so the host frame's console tells what happened.
 */
const WIDGET_FAILURE_MESSAGE = 'The Studio widget stopped.';

/**
 * Mounts the widget in `#app` for the life of the frame, on the Studio's design tokens and element defaults (the
 * classes of the document root) and the origin the server pinned for its links in the `studio-origin` meta element
 * (`pinnedOrigin`), and keeps it running; its host is the frame's parent window.
 */
const widget = Effect.gen(function* () {
  const container = yield* Effect.fromNullishOr(document.querySelector<HTMLElement>('#app'));

  yield* Effect.sync(() => {
    document.documentElement.classList.add(...DOCUMENT_CLASSES);
  });

  const origin = Option.fromNullishOr(document.querySelector(`meta[name="${STUDIO_ORIGIN_META}"]`)).pipe(
    Option.flatMap((element) => {
      return Option.fromNullishOr(element.getAttribute('content'));
    }),
  );

  return yield* BrowserHost.mount(
    WidgetApp,
    {
      origin: pinnedOrigin(origin),
    },
    container,
  ).pipe(Layer.provide(McpAppsBridge.layerWindow(globalThis)), Layer.launch);
}).pipe(
  Effect.tapCause((cause) => {
    return Console.error(WIDGET_FAILURE_MESSAGE, Cause.pretty(cause));
  }),
);

Effect.runFork(widget);
