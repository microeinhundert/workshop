import { Router } from '@effect/ui';
import { TestHost } from '@effect/ui/testing';
import { Context, Effect, Layer } from 'effect';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { recordingClipboard } from '#tests/helpers/clipboard-fixture.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';
import { viewerInUtc } from '#tests/helpers/viewer-zone.ts';

/**
 * What a test reads of the in-memory history its Router runs on: the URLs of its entries, which its pages wrote.
 */
export interface RecordedHistory {
  readonly entries: () => readonly string[];
}

/**
 * The history of the Router that {@link studioAppRecording} builds, so a test can read the URLs a page writes.
 */
export class AddressHistory extends Context.Service<AddressHistory, RecordedHistory>()('@microeinhundert/studio-site/tests/helpers/studio-app-at/AddressHistory') {}

/**
 * The Studio app on a Router at the given URL, answering its queries through the given Studio RPC client. Each build
 * of the layer starts a history of its own (`Router.memory` with `url`), so suites built per test share none.
 */
export const studioAppWith = <Client, Failure, Needs>(url: string, client: Layer.Layer<Client, Failure, Needs>) => {
  return Layer.mergeAll(
    Router.memory({
      routes: StudioRoute,
      url,
    }),
    client,
    recordingClipboard,
    viewerInUtc,
  ).pipe(Layer.provideMerge(TestHost.layer()));
};

/**
 * The Studio app at the given URL, answering its queries through the in-process Studio RPC client.
 */
export const studioAppAt = (url: string) => {
  return studioAppWith(url, studioClientLayer);
};

/**
 * The Studio app at the given URL, answering its queries through the in-process Studio RPC client, with the history its
 * Router runs on provided as {@link AddressHistory}. The history is made in each build of the layer.
 */
export const studioAppRecording = (url: string) => {
  return Layer.unwrap(
    Effect.sync(() => {
      const history = Router.memoryHistory(url);

      return Layer.mergeAll(
        Router.memory({
          history,
          routes: StudioRoute,
        }),
        studioClientLayer,
        recordingClipboard,
        viewerInUtc,
        viewerInUtc,
        Layer.succeed(AddressHistory, history),
      ).pipe(Layer.provideMerge(TestHost.layer()));
    }),
  );
};
