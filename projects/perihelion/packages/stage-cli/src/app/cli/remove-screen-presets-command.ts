// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { ScreenPresetName } from '@microeinhundert/perihelion-remote-control';
import { Array, Console, Effect } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';

/**
 * What `remove-screen-presets` is given: the names of the presets.
 */
interface RemovalFlags extends ConnectionFlags {
  readonly names: readonly ScreenPresetName[];
}

/**
 * Removes the presets named.
 */
const removeScreenPresets = Effect.fn('removeScreenPresets')(function* ({ names, webSocket }: RemovalFlags) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.removeScreenPresets({
      names,
    });
  });
  yield* Console.log(`removed ${Array.join(names, ', ')}`);
});

/**
 * `remote remove-screen-presets`: removes screen presets by their names.
 */
export const removeScreenPresetsCommand = Command.make(
  'remove-screen-presets',
  {
    names: schemaFlag(Primitive.String, 'name', ScreenPresetName).pipe(Flag.atLeast(1), Flag.withDescription('A preset to remove, by its name; repeatable')),
    webSocket: webSocketFlag,
  },
  removeScreenPresets,
).pipe(Command.withDescription('Remove screen presets; panels that show one keep the picture it had last'));
