import { BrowserHost } from '@effect/ui/html';
import { Cause, Console, Effect, Layer } from 'effect';

import { DOCUMENT_CLASSES } from '#src/app/ui/document-styles.ts';
import { WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import { documentOrigin } from '#src/app/ui/widget-origin.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import { canUploadFiles } from '#src/shared/client/mcp-apps/mcp-apps-host-files.ts';
import type { BridgeWindow } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';

/**
 * Logged when the widget could not start or stopped running, so the host frame's console tells what happened.
 */
const WIDGET_FAILURE_MESSAGE = 'The Studio widget stopped.';

/**
 * The frame's window, as the bridge to its host uses it.
 */
const HOST_WINDOW: BridgeWindow = globalThis;

/**
 * Mounts the widget in `#app` for the life of the frame, on the Studio's design tokens and element defaults (the
 * classes of the document root), the origin the server pinned for its links in the `studio-origin` meta element
 * (`documentOrigin`) and whether the host adds its file uploads to the window (`canUploadFiles`), and keeps it running;
 * its host is the frame's parent window.
 */
const widget = Effect.gen(function* () {
  const container = yield* Effect.fromNullishOr(document.querySelector<HTMLElement>('#app'));

  yield* Effect.sync(() => {
    document.documentElement.classList.add(...DOCUMENT_CLASSES);
  });

  return yield* BrowserHost.mount(
    WidgetApp,
    {
      canUpload: canUploadFiles(HOST_WINDOW),
      origin: documentOrigin(document),
    },
    container,
  ).pipe(Layer.provide(McpAppsBridge.layerWindow(HOST_WINDOW)), Layer.launch);
}).pipe(
  Effect.tapCause((cause) => {
    return Console.error(WIDGET_FAILURE_MESSAGE, Cause.pretty(cause));
  }),
);

Effect.runFork(widget);
