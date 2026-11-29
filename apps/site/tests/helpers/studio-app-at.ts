import { Router } from '@effect/ui';
import { TestHost } from '@effect/ui/testing';
import { Layer } from 'effect';

import { StudioRoute } from '#src/routes/studio-route.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The Studio app on the given in-memory history, answering its queries through the given Studio RPC client, so a test
 * can read the URLs a page writes.
 */
export const studioAppWith = <Client, Failure, Needs>(history: Router.History, client: Layer.Layer<Client, Failure, Needs>) => {
  return Layer.mergeAll(
    Router.memory({
      history,
      routes: StudioRoute,
    }),
    client,
  ).pipe(Layer.provideMerge(TestHost.layer()));
};

/**
 * The Studio app on the given in-memory history, answering its queries through the in-process Studio RPC client.
 */
export const studioAppOn = (history: Router.History) => {
  return studioAppWith(history, studioClientLayer);
};

/**
 * The Studio app at the given URL, answering its queries through the in-process Studio RPC client.
 */
export const studioAppAt = (url: string) => {
  return studioAppOn(Router.memoryHistory(url));
};
