// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { type LightColour, PresetName } from '@microeinhundert/perihelion-remote-control';
import { Array, Console, Effect, Tuple } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { type ConnectionFlags, onStage, printProgrammed, webSocketFlag } from '#src/app/cli/remote-connection.ts';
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
const setColourPresetsCommand = Command.make(
  'set-color-presets',
  {
    color: schemaFlag(Primitive.String, 'color', ColourText).pipe(Flag.withMetavar('r,g,b'), Flag.withDescription('The colour, linear red,green,blue each 0 to 1, such as 1,0.1,0.05')),
    name: schemaFlag(Primitive.String, 'name', PresetName).pipe(Flag.withDescription('The name: a letter, then letters, digits, spaces, - and _, 32 characters at most; one the desk holds takes the new colour')),
    webSocket: webSocketFlag,
  },
  setColourPresets,
).pipe(Command.withDescription('Store a colour under a name, which every colour flag takes in place of its channels, and which everything that follows it changes with; it stays until removed'));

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
const removeColourPresetsCommand = Command.make(
  'remove-color-presets',
  {
    names: schemaFlag(Primitive.String, 'name', PresetName).pipe(Flag.atLeast(1), Flag.withDescription('A preset to remove, by its name; repeatable')),
    webSocket: webSocketFlag,
  },
  removeColourPresets,
).pipe(Command.withDescription('Remove colour presets; what followed one keeps the colour it had last'));

/**
 * The commands of the colour presets, in the order the help lists them.
 */
export const colourPresetCommands = Tuple.make(setColourPresetsCommand, removeColourPresetsCommand);
