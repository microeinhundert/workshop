// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { provideBuilt } from '@microeinhundert/effect-kit';
import { stateChanges } from '@microeinhundert/perihelion-remote-control';
import { Effect, Stream } from 'effect';
import { Command } from 'effect/cli';

import { requestFailed, webSocketConnection } from '#src/app/cli/remote-connection.ts';
import { printState } from '#src/app/cli/remote-output.ts';

/**
 * Prints the stage's state each time it changes, until interrupted; the subscription ends with the command.
 */
const watch = Effect.fn('watch')(function* () {
  yield* stateChanges.pipe(Stream.runForEach(printState), provideBuilt(webSocketConnection), Effect.mapError(requestFailed));
});

/**
 * `remote watch`: prints the stage's state each time it changes, over the WebSocket server.
 */
export const watchCommand = Command.make('watch', {}, watch).pipe(Command.withDescription('Print the stage’s state as JSON each time it changes, at most ten lines a second, until interrupted (Ctrl-C); always over the WebSocket server on 30020'));
