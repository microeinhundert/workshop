import { Router } from '@effect/ui';
import { BrowserRouter, HtmlHydrate } from '@effect/ui/html';
import { Effect, Option, Schema } from 'effect';

import { RenderedStateSchema } from '#src/app/ui/rendered-state.ts';
import { STUDIO_CLIENT_ROUTES, StudioApp } from '#src/app/ui/studio-app.ts';
import { StudioRoute } from '#src/app/ui/studio-route.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';

/**
 * Decodes the JSON of the state script the server rendered.
 */
const decodeRenderedState = Schema.decodeUnknownEffect(Schema.fromJsonString(RenderedStateSchema));

/**
 * The text of the element the given selector finds, empty when the page has none.
 */
const textOf = (selector: string) => {
  return Option.fromNullishOr(document.querySelector(selector)?.textContent).pipe(
    Option.getOrElse(() => {
      return '';
    }),
  );
};

/**
 * Hydrates the server-rendered Studio app in `#app` with the state the server shipped, so its instances adopt the
 * server's DOM and the queries it settled are not fetched again; it then keeps the app running. The browser Router
 * takes over the links of the Effect UI pages only, and the queries call the Worker over HTTP.
 */
export const hydrateStudio = Effect.gen(function* () {
  const container = yield* Effect.fromNullishOr(document.querySelector<HTMLElement>('#app'));
  const state = yield* decodeRenderedState(textOf('#state'));
  const root = yield* HtmlHydrate.hydrateEffect(StudioApp, Router.props(StudioRoute), container, state);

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
