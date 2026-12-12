import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Config, Duration, Effect, FileSystem, Layer } from 'effect';
import { Digest } from 'effect/crypto';

import { underSocketMutex } from '#src/shared/lib/build-lock-socket.ts';

/**
 * Holds the socket mutex of the checkout in `HOLD_ROOT` until the process is ended, and writes the file `HOLD_READY`
 * once it does. Run by `build-lock-socket.test.ts` in a process of its own, to be ended. `underSocketMutex` holds the
 * socket only while its attempt runs, so the attempt must not end: it sleeps for ever.
 */
const holding = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const root = yield* Config.String('HOLD_ROOT');
  const ready = yield* Config.String('HOLD_READY');

  return yield* underSocketMutex(root, fileSystem.writeFileString(ready, 'held').pipe(Effect.andThen(Effect.sleep(Duration.seconds(1)).pipe(Effect.forever))));
});

holding.pipe(Effect.provide(Layer.merge(NodeServices.layer, Digest.layerWebCrypto)), NodeRuntime.runMain());
