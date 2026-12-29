import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { Effect, Layer, MutableRef } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';

import { FreeSpace } from '#src/shared/api/free-space.ts';

/**
 * Room for any Version of a test.
 */
export const PLENTY = 1_000_000_000_000;

/**
 * The platform of a test that installs: Node's own services, with keys and
 * signatures. The room of the disk is each test's own ({@link roomOf}).
 */
export const INSTALL_PLATFORM = Layer.mergeAll(NodeServices.layer, NodeHttpClient.layerUndici, Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)));

/**
 * A disk that has as much room as a test says at the time.
 */
export const roomOf = (free: MutableRef.MutableRef<number>) => {
  return FreeSpace.of({
    bytesAt: () => {
      return Effect.sync(() => {
        return MutableRef.get(free);
      });
    },
  });
};
