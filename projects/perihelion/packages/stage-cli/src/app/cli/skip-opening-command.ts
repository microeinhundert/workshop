// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Console, Effect } from 'effect';
import { Command } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';

/**
 * Ends the Opening that plays.
 */
const skipOpening = Effect.fn('skipOpening')(function* ({ webSocket }: ConnectionFlags) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.skipOpening;
  });
  yield* Console.log('skipped the Opening');
});

/**
 * `remote skip-opening`: ends the Opening that plays on the Show's first beat.
 */
export const skipOpeningCommand = Command.make(
  'skip-opening',
  {
    webSocket: webSocketFlag,
  },
  skipOpening,
).pipe(Command.withDescription('End the Opening that plays: the Show’s first beat comes within a second. Changes nothing while the Show plays'));
