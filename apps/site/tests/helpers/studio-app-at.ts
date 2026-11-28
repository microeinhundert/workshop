import { Router } from '@effect/ui';
import { TestHost } from '@effect/ui/testing';
import { Layer } from 'effect';

import { StudioRoute } from '#src/app/ui/studio-route.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The Studio app at the given URL, answering its queries through the in-process Studio RPC client.
 */
export const studioAppAt = (url: string) => {
  return Layer.mergeAll(
    Router.memory({
      routes: StudioRoute,
      url,
    }),
    studioClientLayer,
  ).pipe(Layer.provideMerge(TestHost.layer()));
};
