// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { DrawingName } from '@microeinhundert/perihelion-remote-control';
import { Array, Console, Effect } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';

/**
 * What `remove-screen-drawings` is given: the names of the drawings.
 */
interface RemovalFlags extends ConnectionFlags {
  readonly names: readonly DrawingName[];
}

/**
 * Removes the drawings named.
 */
const removeScreenDrawings = Effect.fn('removeScreenDrawings')(function* ({ names, webSocket }: RemovalFlags) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.removeScreenDrawings({
      names,
    });
  });
  yield* Console.log(`removed ${Array.join(names, ', ')}`);
});

/**
 * `remote remove-screen-drawings`: removes drawings by their names.
 */
export const removeScreenDrawingsCommand = Command.make(
  'remove-screen-drawings',
  {
    names: schemaFlag(Primitive.String, 'name', DrawingName).pipe(Flag.atLeast(1), Flag.withDescription('A drawing to remove, by its name; repeatable')),
    webSocket: webSocketFlag,
  },
  removeScreenDrawings,
).pipe(Command.withDescription('Remove drawings; panels that show one go on showing it'));
