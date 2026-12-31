// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { printState } from '#src/app/cli/remote-output.ts';

/**
 * Prints the stage's state as one line of JSON.
 */
const getState = Effect.fn('getState')(function* ({ webSocket }: ConnectionFlags) {
  const state = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.state;
  });

  yield* printState(state);
});

/**
 * `remote get-state`: prints the stage's state as JSON.
 */
export const getStateCommand = Command.make(
  'get-state',
  {
    webSocket: webSocketFlag,
  },
  getState,
).pipe(
  Command.withDescription(
    'Print the stage’s state as JSON: whether the Opening or the Show plays and how long the Opening still does, the transport, the Track that is loaded, on its way or failed, the tempo, beat and Act, the View, where each channel’s values come from, the colour presets, the screen presets, the drawings and what the LED panels show, and how it has the flashes',
  ),
);
