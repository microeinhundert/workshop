import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Config, Duration, Effect, FileSystem } from 'effect';

import { underSocketMutex } from '#tooling/pack/build-lock-socket.ts';

/**
 * Holds the socket mutex of the checkout in `HOLD_ROOT` until the process is ended, and writes the file `HOLD_READY` once
 * it does. Run by `build-lock-socket.test.ts` in a process of its own, to be ended. The mutex's socket does not keep the
 * process alive, so a sleep that repeats does.
 */
const holding = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const root = yield* Config.String('HOLD_ROOT');
  const ready = yield* Config.String('HOLD_READY');

  return yield* underSocketMutex(root, fileSystem.writeFileString(ready, 'held').pipe(Effect.andThen(Effect.sleep(Duration.seconds(1)).pipe(Effect.forever))));
});

holding.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
