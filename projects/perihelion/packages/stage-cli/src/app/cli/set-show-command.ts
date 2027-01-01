// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { ActIndex, Beat, ClockTempo, ConfettiPieces, FASTEST_TEMPO, JetMask, Level, LONGEST_SCORE, MOST_ACTS, MOST_BEATS, ScoreSeconds, ScreenLook, ScreenMotif, type ShowParameters } from '@microeinhundert/perihelion-remote-control';
import { Array, Effect, Option } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { colourFlag } from '#src/app/cli/colour-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { printProgrammed } from '#src/app/cli/remote-output.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';

/**
 * The groups of the show's state that flags give fields of, each with its fields.
 */
type ShowGroups = Required<Pick<ShowParameters, 'clock' | 'effects' | 'palette' | 'screens'>>;

/**
 * What a flag that is given does to the show's state: sets its field, and leaves the others as they are.
 */
type SetField = (show: ShowParameters) => ShowParameters;

/**
 * What `set-show` is given: what each of its flags sets, none where it is not given.
 */
interface ShowFlags extends ConnectionFlags {
  readonly fields: readonly Option.Option<SetField>[];
}

/**
 * Has a flag set a field of a group of the show's state.
 */
const inGroup = <Group extends keyof ShowGroups, Field extends keyof ShowGroups[Group]>(group: Group, field: Field) => {
  return (flag: Flag.Flag<Option.Option<Required<ShowGroups[Group]>[Field]>>) => {
    return Flag.map(
      flag,
      Option.map((value): SetField => {
        return (show) => {
          return {
            ...show,
            [group]: {
              ...show[group],
              [field]: value,
            },
          };
        };
      }),
    );
  };
};

/**
 * Flies the baffles in or out.
 */
const flyBaffles = (areBafflesFlownIn: boolean): SetField => {
  return (show) => {
    return {
      ...show,
      areBafflesFlownIn,
    };
  };
};

/**
 * The flag of the show time an effect fires at, which gives the effect's firing.
 */
const firedAtFlag = (name: string, effect: string) => {
  return schemaFlag(Primitive.Finite, name, ScoreSeconds).pipe(
    Flag.withMetavar('seconds'),
    Flag.map((startSeconds) => {
      return {
        startSeconds,
      };
    }),
    Flag.optional,
    Flag.withDescription(`Fire the ${effect} at this show time, 0 to ${LONGEST_SCORE} seconds, for as long as the built-in Show does; past the Score’s end it does not fire`),
  );
};

/**
 * The flags of the show's state, each with the field it sets, in the order the help lists them. A
 * list and no object nested as the state is, since the help would then list them by their groups.
 */
const SHOW_FLAGS = [
  schemaFlag(Primitive.Int, 'act', ActIndex).pipe(Flag.optional, Flag.withDescription(`The Act whose Looks play, 0 to ${MOST_ACTS - 1}; one the Score does not have is its last`), inGroup('clock', 'act')),
  schemaFlag(Primitive.Finite, 'backdrop-level', Level).pipe(Flag.optional, Flag.withDescription('The level the screens’ look falls to under the Cue’s graphic, 0 to 1'), inGroup('screens', 'backdropLevel')),
  Flag.Boolean('baffles').pipe(Flag.optional, Flag.withDescription('Fly the baffles in over the stage, closing the space above the Rig (--no-baffles: out)'), Flag.map(Option.map(flyBaffles))),
  schemaFlag(Primitive.Finite, 'beat', Beat).pipe(Flag.optional, Flag.withDescription(`The beat every chase and truss moves on, 0 to ${MOST_BEATS}; one past the end of the Score is its end`), inGroup('clock', 'beat')),
  firedAtFlag('confetti-at', 'confetti cannons').pipe(inGroup('effects', 'confetti')),
  schemaFlag(Primitive.Int, 'confetti-pieces', ConfettiPieces).pipe(Flag.optional, Flag.withDescription('How many pieces of confetti the cannons throw together, 0 to 1000000; the show throws 500000'), inGroup('effects', 'confettiPieces')),
  schemaFlag(Primitive.Finite, 'flame-level', Level).pipe(Flag.optional, Flag.withDescription('How bright the fireballs are, and with it how high they burn, 0 to 1; left out, they burn at their full'), inGroup('effects', 'flameLevel')),
  firedAtFlag('flames-at', 'flame units').pipe(inGroup('effects', 'flames')),
  schemaFlag(Primitive.Int, 'jet-mask', JetMask).pipe(Flag.optional, Flag.withDescription('Which CO2 jets blast, bit j for jet j, 0 to 63: 0 to 2 left from the centre out, 3 to 5 right'), inGroup('effects', 'jetMask')),
  firedAtFlag('jets-at', 'CO2 jets').pipe(inGroup('effects', 'jets')),
  wordFlag('look', ScreenLook.literals).pipe(Flag.optional, Flag.withDescription('The LED wall’s look'), inGroup('screens', 'look')),
  wordFlag('motif', ScreenMotif.literals).pipe(Flag.optional, Flag.withDescription('The LED wall’s graphic over the look'), inGroup('screens', 'motif')),
  schemaFlag(Primitive.Finite, 'motif-level', Level).pipe(Flag.optional, Flag.withDescription('How strongly the graphic shows, 0 to 1'), inGroup('screens', 'motifLevel')),
  colourFlag('primary', 'The key colour: the apron, the Rails, the screens’ highlights').pipe(inGroup('palette', 'primary')),
  colourFlag('screen-primary', 'The LED wall’s highlights, the key colour where not given').pipe(inGroup('screens', 'primary')),
  colourFlag('screen-secondary', 'The LED wall’s depths, the accent colour where not given').pipe(inGroup('screens', 'secondary')),
  colourFlag('secondary', 'The accent colour: the rear truss, the ladders, the back row, the screens’ depths').pipe(inGroup('palette', 'secondary')),
  firedAtFlag('smoke-bed-at', 'smoke machines upstage and in the wings').pipe(inGroup('effects', 'smokeBed')),
  firedAtFlag('smoke-columns-at', 'smoke machines along the stage lip').pipe(inGroup('effects', 'smokeColumns')),
  firedAtFlag('sparks-at', 'sparks').pipe(inGroup('effects', 'sparks')),
  schemaFlag(Primitive.Finite, 'tempo', ClockTempo).pipe(Flag.optional, Flag.withDescription(`The tempo the Looks read, 0 to ${FASTEST_TEMPO} beats per minute`), inGroup('clock', 'tempo')),
  schemaFlag(Primitive.Finite, 'wall-level', Level).pipe(Flag.optional, Flag.withDescription('The LED walls’ master level, 0 to 1 of their full white; the show runs at 0.12'), inGroup('screens', 'wallLevel')),
];

/**
 * The show's state before a flag sets a field of it.
 */
const NOTHING_SET: ShowParameters = {};

/**
 * Programs the show's state beside the Rig.
 */
const setShow = Effect.fn('setShow')(function* ({ fields, webSocket }: ShowFlags) {
  const parameters = Array.reduce(Array.getSomes(fields), NOTHING_SET, (show, setField) => {
    return setField(show);
  });

  const answer = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setShow(parameters);
  });

  yield* printProgrammed('show', answer);
});

/**
 * `remote set-show`: programs the show's state a person sets by hand: the
 * Act, tempo and beat, the palette, the screens, the effects and the baffles.
 */
export const setShowCommand = Command.make(
  'set-show',
  {
    fields: SHOW_FLAGS,
    webSocket: webSocketFlag,
  },
  setShow,
).pipe(Command.withDescription('Program the show’s state beside the Rig until released (release --channel show); a programmed Act plays its Looks'));
