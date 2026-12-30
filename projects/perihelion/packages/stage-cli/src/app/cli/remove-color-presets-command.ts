// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { PresetName } from '@microeinhundert/perihelion-remote-control';
import { Array, Console, Effect } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';

/**
 * What `remove-color-presets` is given: the names of the presets.
 */
interface RemovalFlags extends ConnectionFlags {
  readonly names: readonly PresetName[];
}

/**
 * Removes the presets named.
 */
const removeColourPresets = Effect.fn('removeColourPresets')(function* ({ names, webSocket }: RemovalFlags) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.removeColourPresets({
      names,
    });
  });
  yield* Console.log(`removed ${Array.join(names, ', ')}`);
});

/**
 * `remote remove-color-presets`: removes colour presets by their names.
 */
export const removeColourPresetsCommand = Command.make(
  'remove-color-presets',
  {
    names: schemaFlag(Primitive.String, 'name', PresetName).pipe(Flag.atLeast(1), Flag.withDescription('A preset to remove, by its name; repeatable')),
    webSocket: webSocketFlag,
  },
  removeColourPresets,
).pipe(Command.withDescription('Remove colour presets; what followed one keeps the colour it had last'));
