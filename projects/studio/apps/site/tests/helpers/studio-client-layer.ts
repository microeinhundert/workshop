import { Layer } from 'effect';

import { inProcessRpcClient } from '#src/app/rpc/in-process-rpc-client.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { applicationLayer } from '#tests/helpers/application-fixture.ts';
import { studio, StudioFixture, type StudioOptions } from '#tests/helpers/studio-fixture.ts';

/**
 * The Studio RPC client a server render reads through, on the in-memory application, called as the fixture user; the
 * application's services stay available to seed what a test reads.
 */
export const studioClientLayer = inProcessRpcClient.pipe(Layer.provideMerge(applicationLayer));

/**
 * The Studio RPC client a browser calls the fixture Worker with, as the fixture user, over HTTP; the fixture, started
 * with the given options, stays available to seed what a test reads. Commands that submit generations run to their end
 * only over this client.
 */
export const fixtureClientLayerWith = (options: StudioOptions) => {
  return Layer.effect(
    StudioRpcClient,
    StudioFixture.use((studioFixture) => {
      return studioFixture.rpc();
    }),
  ).pipe(Layer.provideMerge(Layer.effect(StudioFixture, studio(options))));
};

/**
 * The Studio RPC client a browser calls the fixture Worker with, as the fixture user, over HTTP, on the fixture's
 * defaults.
 */
export const fixtureClientLayer = fixtureClientLayerWith({});
