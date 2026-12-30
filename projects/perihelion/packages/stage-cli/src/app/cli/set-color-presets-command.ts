// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { type LightColour, PresetName } from '@microeinhundert/perihelion-remote-control';
import { Effect } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { printProgrammed } from '#src/app/cli/remote-output.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { ColourText } from '#src/features/remote/model/colour-text.ts';

/**
 * What `set-color-presets` is given: a colour and the name to store it under.
 */
interface StoreFlags extends ConnectionFlags {
  readonly color: LightColour;
  readonly name: PresetName;
}

/**
 * Stores a colour under a name.
 */
const setColourPresets = Effect.fn('setColourPresets')(function* ({ color, name, webSocket }: StoreFlags) {
  const answer = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setColourPresets({
      presets: [
        {
          color,
          name,
        },
      ],
    });
  });

  yield* printProgrammed(`preset ${name}`, answer);
});

/**
 * `remote set-color-presets`: stores a colour under a name.
 */
export const setColourPresetsCommand = Command.make(
  'set-color-presets',
  {
    color: schemaFlag(Primitive.String, 'color', ColourText).pipe(Flag.withMetavar('r,g,b'), Flag.withDescription('The colour, linear red,green,blue each 0 to 1, such as 1,0.1,0.05')),
    name: schemaFlag(Primitive.String, 'name', PresetName).pipe(Flag.withDescription('The name: a letter, then letters, digits, spaces, - and _, 32 characters at most; one the desk holds takes the new colour')),
    webSocket: webSocketFlag,
  },
  setColourPresets,
).pipe(Command.withDescription('Store a colour under a name, which every colour flag takes in place of its channels, and which everything that follows it changes with; it stays until removed'));
