// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { type ScreenLayer, ScreenPresetName } from '@microeinhundert/perihelion-remote-control';
import { Effect } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { layerFlag } from '#src/app/cli/layer-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { printProgrammed } from '#src/app/cli/remote-output.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';

/**
 * What `set-screen-presets` is given: the layers of a picture and the name to store it under.
 */
interface StoreFlags extends ConnectionFlags {
  readonly layers: readonly ScreenLayer[];
  readonly name: ScreenPresetName;
}

/**
 * Stores a picture under a name.
 */
const setScreenPresets = Effect.fn('setScreenPresets')(function* ({ layers, name, webSocket }: StoreFlags) {
  const answer = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setScreenPresets({
      presets: [
        {
          layers,
          name,
        },
      ],
    });
  });

  yield* printProgrammed(`screen preset ${name}`, answer);
});

/**
 * `remote set-screen-presets`: stores a picture for the LED panels under a name.
 */
export const setScreenPresetsCommand = Command.make(
  'set-screen-presets',
  {
    layers: layerFlag(1),
    name: schemaFlag(Primitive.String, 'name', ScreenPresetName).pipe(
      Flag.withDescription('The name: a letter, then letters, digits, spaces, - and _, 32 characters at most; one the desk holds takes the new layers, and the panels that show it change with it'),
    ),
    webSocket: webSocketFlag,
  },
  setScreenPresets,
).pipe(Command.withDescription('Store a picture of 1 to 4 layers under a name, which set-screens shows with --preset; it stays until removed'));
