// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Console, Effect } from 'effect';
import { Command } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';

/**
 * Goes back to the built-in Show without a Track.
 */
const unloadTrack = Effect.fn('unloadTrack')(function* ({ webSocket }: ConnectionFlags) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.unloadTrack;
  });
  yield* Console.log('unloaded the Track');
});

/**
 * `remote unload-track`: goes back to the built-in Show without a Track.
 */
export const unloadTrackCommand = Command.make(
  'unload-track',
  {
    webSocket: webSocketFlag,
  },
  unloadTrack,
).pipe(Command.withDescription('Go back to the built-in Show without a Track, and drop one that is still being fetched'));
