import { DevTools } from '@effect/ui-devtools';
import { BrowserRouter, HtmlHydrate } from '@effect/ui/html';
import { Clipboard } from '@microeinhundert/studio-ui';
import { DateTime, Effect, Function, Layer, Option, Schema } from 'effect';

import { markHydrated } from '#src/app/ui/hydration-mark.ts';
import { pageFailureReportingLayer } from '#src/app/ui/page-failure-reporting.ts';
import { RenderedStateSchema } from '#src/app/ui/rendered-state.ts';
import { StudioApp } from '#src/app/ui/studio-app/studio-app.ts';
import { STUDIO_CLIENT_ROUTES } from '#src/app/ui/studio-client-routes.ts';
import { studioHydrationProps } from '#src/app/ui/studio-hydration-props.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';

/**
 * Decodes the JSON of the state script the server rendered.
 */
const decodeRenderedState = Schema.decodeUnknownEffect(Schema.fromJsonString(RenderedStateSchema));

/**
 * Whether the Effect UI DevTools run, under `vp dev` with the DevTools on only.
 */
const DEVTOOLS_RUNNING = import.meta.env.STUDIO_DEVTOOLS === 'true';

/**
 * The DevTools overlay, logging the app's messages to the DevTools server, under `vp dev`; nothing in a build, which
 * folds the branch and drops the package.
 */
const studioDevTools = DEVTOOLS_RUNNING
  ? DevTools.layer({
      server: import.meta.env.STUDIO_DEVTOOLS_SERVER,
    })
  : Layer.empty;

/**
 * The text of the element the given selector finds, empty when the page has none.
 */
const textOf = (selector: string) => {
  return Option.fromNullishOr(document.querySelector(selector)?.textContent).pipe(Option.getOrElse(Function.constant('')));
};

/**
 * Hydrates the server-rendered Studio app in `#app` with the state the server shipped and the root props it rendered
 * with (`studioHydrationProps`: those it shipped with a rejection, else the URL's), so its instances adopt the server's
 * DOM and the queries it settled are not fetched again; it then keeps the app running. What its code hands
 * `ErrorReporter.report` is logged by `pageFailureReportingLayer`. The browser Router takes over
 * the links of the Effect UI pages only, and the queries call the Worker over HTTP. Shipped root props that do not
 * decode (`HtmlHydrate.decodeProps`) fail it without recovery: the server and this script ship from one build, so no
 * fallback props could describe the page the server rendered, and the server's HTML stays as it is, its forms posting
 * and its links loading without JavaScript, while the entry logs the failure. Once the app has adopted the DOM it marks
 * the document hydrated (`markHydrated`). Under `vp dev` the DevTools overlay
 * inspects it.
 */
export const hydrateStudio = Effect.gen(function* () {
  const container = yield* Effect.fromNullishOr(document.querySelector<HTMLElement>('#app'));
  const state = yield* decodeRenderedState(textOf('#state'));
  const root = yield* HtmlHydrate.hydrateEffect(StudioApp, studioHydrationProps(state), container, state);

  yield* root.adopted;
  yield* markHydrated(document.documentElement);

  return yield* Effect.never;
}).pipe(
  Effect.scoped,
  Effect.provide([
    BrowserRouter.layer({
      routes: STUDIO_CLIENT_ROUTES,
    }),
    StudioRpcClient.layerHttp,
    Clipboard.layerBrowser,
    DateTime.layerCurrentZoneLocal,
    pageFailureReportingLayer,
    studioDevTools,
  ]),
);
