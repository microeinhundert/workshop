import { BrowserRouter, HtmlHydrate } from '@effect/ui/html';
import { Effect, Function, Option, Schema } from 'effect';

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
 * The text of the element the given selector finds, empty when the page has none.
 */
const textOf = (selector: string) => {
  return Option.fromNullishOr(document.querySelector(selector)?.textContent).pipe(Option.getOrElse(Function.constant('')));
};

/**
 * Hydrates the server-rendered Studio app in `#app` with the state the server shipped and the root props it rendered
 * with (`studioHydrationProps`: those it shipped with a rejection, else the URL's), so its instances adopt the server's
 * DOM and the queries it settled are not fetched again; it then keeps the app running. The browser Router takes over
 * the links of the Effect UI pages only, and the queries call the Worker over HTTP. Shipped root props that do not
 * decode (`HtmlHydrate.decodeProps`) fail it without recovery: the server and this script ship from one build, so no
 * fallback props could describe the page the server rendered, and the server's HTML stays as it is, its forms posting
 * and its links loading without JavaScript, while the entry logs the failure.
 */
export const hydrateStudio = Effect.gen(function* () {
  const container = yield* Effect.fromNullishOr(document.querySelector<HTMLElement>('#app'));
  const state = yield* decodeRenderedState(textOf('#state'));
  const root = yield* HtmlHydrate.hydrateEffect(StudioApp, studioHydrationProps(state), container, state);

  yield* root.adopted;

  return yield* Effect.never;
}).pipe(
  Effect.scoped,
  Effect.provide([
    BrowserRouter.layer({
      routes: STUDIO_CLIENT_ROUTES,
    }),
    StudioRpcClient.layerHttp,
  ]),
);
