// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Console, Effect } from 'effect';
import { Command } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';

/**
 * Jumps the transport to the start of the next Act.
 */
const nextAct = Effect.fn('nextAct')(function* ({ webSocket }: ConnectionFlags) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.nextAct;
  });
  yield* Console.log('moved to the next Act');
});

/**
 * `remote next-act`: jumps the transport to the start of the next Act.
 */
export const nextActCommand = Command.make(
  'next-act',
  {
    webSocket: webSocketFlag,
  },
  nextAct,
).pipe(Command.withDescription('Jump the transport to the start of the next Act, from the last back to the first'));
