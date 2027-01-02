// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { FlashesLeftOut } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Schema } from 'effect';
import { Command } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';

/**
 * Writes which flashes are left out as one line of JSON.
 */
const encodeFlashesLeftOut = Schema.encodeEffect(Schema.fromJsonString(FlashesLeftOut));

/**
 * Prints which flashes of the Score that plays are left out, as one line of JSON in the client's words.
 */
const getFlashesLeftOut = Effect.fn('getFlashesLeftOut')(function* ({ webSocket }: ConnectionFlags) {
  const flashesLeftOut = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.flashesLeftOut;
  });

  const line = yield* encodeFlashesLeftOut(flashesLeftOut).pipe(Effect.orDie);

  yield* Console.log(line);
});

/**
 * `remote get-flashes-left-out`: prints which flashes of the Score that plays are left out as JSON.
 */
export const getFlashesLeftOutCommand = Command.make(
  'get-flashes-left-out',
  {
    webSocket: webSocketFlag,
  },
  getFlashesLeftOut,
).pipe(Command.withDescription('Print as JSON which flashes of the Score that plays the limit on flicker leaves out, by Clip and beat, and whether the stage is still looking the Score over'));
