// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { ActIndex, Beat, ClockTempo, ConfettiPieces, JetMask, Level, ScreenLook, ScreenMotif, ShowSeconds, StageColour } from '@microeinhundert/perihelion-remote-control';
import { Array, Effect, Option, Record, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { colourFlag } from '#src/app/cli/colour-flag.ts';
import { given } from '#src/app/cli/given-flag.ts';
import { type ConnectionFlags, onStage, printProgrammed, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';

/**
 * The firing of an effect at a show time.
 */
const Firing = Schema.Struct({
  startSeconds: ShowSeconds,
});

/**
 * The show's state as the flags of `set-show` give it, each field and each group none where nothing of it is given;
 * written as the client's `ShowParameters` with only the fields given.
 */
const ShowFlags = Schema.Struct({
  areBafflesFlownIn: given(Schema.Boolean),
  clock: Schema.OptionFromOptionalKey(
    Schema.Struct({
      act: given(ActIndex),
      beat: given(Beat),
      tempo: given(ClockTempo),
    }),
  ),
  effects: Schema.OptionFromOptionalKey(
    Schema.Struct({
      confetti: given(Firing),
      confettiPieces: given(ConfettiPieces),
      flameLevel: given(Level),
      flames: given(Firing),
      jetMask: given(JetMask),
      jets: given(Firing),
      smokeBed: given(Firing),
      smokeColumns: given(Firing),
      sparks: given(Firing),
    }),
  ),
  palette: Schema.OptionFromOptionalKey(
    Schema.Struct({
      primary: given(StageColour),
      secondary: given(StageColour),
    }),
  ),
  screens: Schema.OptionFromOptionalKey(
    Schema.Struct({
      backdropLevel: given(Level),
      look: given(ScreenLook),
      motif: given(ScreenMotif),
      motifLevel: given(Level),
      primary: given(StageColour),
      secondary: given(StageColour),
      wallLevel: given(Level),
    }),
  ),
});

/**
 * A group of fields of the show's state, each given or none.
 */
type GivenFields = {
  readonly [Field in string]: Option.Option<unknown>;
};

/**
 * A group of fields, none where none of its fields is given.
 */
const anyGiven = <Group extends GivenFields>(group: Group) => {
  return Option.liftPredicate(group, (fields) => {
    return Array.some(Record.values(fields), Option.isSome);
  });
};

/**
 * Writes the show's state as the client's parameters; values the flags already read always write.
 */
const showParameters = Schema.encodeEffect(ShowFlags);

/**
 * What `set-show` is given: a flag for each field a person sets by hand.
 */
interface ShowFlagValues extends ConnectionFlags {
  readonly act: Option.Option<ActIndex>;
  readonly backdropLevel: Option.Option<Level>;
  readonly baffles: Option.Option<boolean>;
  readonly beat: Option.Option<Beat>;
  readonly confettiAt: Option.Option<ShowSeconds>;
  readonly confettiPieces: Option.Option<typeof ConfettiPieces.Type>;
  readonly flameLevel: Option.Option<Level>;
  readonly flamesAt: Option.Option<ShowSeconds>;
  readonly jetMask: Option.Option<typeof JetMask.Type>;
  readonly jetsAt: Option.Option<ShowSeconds>;
  readonly look: Option.Option<ScreenLook>;
  readonly motif: Option.Option<ScreenMotif>;
  readonly motifLevel: Option.Option<Level>;
  readonly primary: Option.Option<StageColour>;
  readonly screenPrimary: Option.Option<StageColour>;
  readonly screenSecondary: Option.Option<StageColour>;
  readonly secondary: Option.Option<StageColour>;
  readonly smokeBedAt: Option.Option<ShowSeconds>;
  readonly smokeColumnsAt: Option.Option<ShowSeconds>;
  readonly sparksAt: Option.Option<ShowSeconds>;
  readonly tempo: Option.Option<ClockTempo>;
  readonly wallLevel: Option.Option<Level>;
}

/**
 * The firing of an effect at a show time, none where no time is given.
 */
const firedAt = (seconds: Option.Option<ShowSeconds>) => {
  return Option.map(seconds, (startSeconds) => {
    return {
      startSeconds,
    };
  });
};

/**
 * The effects the flags give.
 */
const effectsOf = (flags: ShowFlagValues) => {
  return anyGiven({
    confetti: firedAt(flags.confettiAt),
    confettiPieces: flags.confettiPieces,
    flameLevel: flags.flameLevel,
    flames: firedAt(flags.flamesAt),
    jetMask: flags.jetMask,
    jets: firedAt(flags.jetsAt),
    smokeBed: firedAt(flags.smokeBedAt),
    smokeColumns: firedAt(flags.smokeColumnsAt),
    sparks: firedAt(flags.sparksAt),
  });
};

/**
 * The show's state the flags give, by group.
 */
const showOf = (flags: ShowFlagValues): typeof ShowFlags.Type => {
  return {
    areBafflesFlownIn: flags.baffles,
    clock: anyGiven({
      act: flags.act,
      beat: flags.beat,
      tempo: flags.tempo,
    }),
    effects: effectsOf(flags),
    palette: anyGiven({
      primary: flags.primary,
      secondary: flags.secondary,
    }),
    screens: anyGiven({
      backdropLevel: flags.backdropLevel,
      look: flags.look,
      motif: flags.motif,
      motifLevel: flags.motifLevel,
      primary: flags.screenPrimary,
      secondary: flags.screenSecondary,
      wallLevel: flags.wallLevel,
    }),
  };
};

/**
 * Programs the show's state beside the Rig.
 */
const setShow = Effect.fn('setShow')(function* (flags: ShowFlagValues) {
  const parameters = yield* showParameters(showOf(flags)).pipe(Effect.orDie);

  const answer = yield* onStage(flags.webSocket, (stageRemote) => {
    return stageRemote.setShow(parameters);
  });

  yield* printProgrammed('show', answer);
});

/**
 * The flag of the show time an effect fires at.
 */
const firedAtFlag = (name: string, effect: string) => {
  return schemaFlag(Primitive.Finite, name, ShowSeconds).pipe(Flag.withMetavar('seconds'), Flag.optional, Flag.withDescription(`Fire the ${effect} at this show time, 0 to 90 seconds, for playback’s length`));
};

/**
 * `remote set-show`: programs the show's state a person sets by hand: the
 * Act, tempo and beat, the palette, the screens, the effects and the baffles.
 */
export const setShowCommand = Command.make(
  'set-show',
  {
    act: schemaFlag(Primitive.Int, 'act', ActIndex).pipe(Flag.optional, Flag.withDescription('The Act whose Looks play, 0 to 5')),
    backdropLevel: schemaFlag(Primitive.Finite, 'backdrop-level', Level).pipe(Flag.optional, Flag.withDescription('The level the screens’ look falls to under the Cue’s graphic, 0 to 1')),
    baffles: Flag.Boolean('baffles').pipe(Flag.optional, Flag.withDescription('Fly the baffles in over the stage, closing the space above the Rig (--no-baffles: out)')),
    beat: schemaFlag(Primitive.Finite, 'beat', Beat).pipe(Flag.optional, Flag.withDescription('The beat every chase and truss moves on, 0 to 192')),
    confettiAt: firedAtFlag('confetti-at', 'confetti cannons'),
    confettiPieces: schemaFlag(Primitive.Int, 'confetti-pieces', ConfettiPieces).pipe(Flag.optional, Flag.withDescription('How many pieces of confetti the cannons throw together, 0 to 1000000; the show throws 500000')),
    flameLevel: schemaFlag(Primitive.Finite, 'flame-level', Level).pipe(Flag.optional, Flag.withDescription('The fireballs’ brightness, 0 to 1, which lights the stage and dims the heads')),
    flamesAt: firedAtFlag('flames-at', 'flame units'),
    jetMask: schemaFlag(Primitive.Int, 'jet-mask', JetMask).pipe(Flag.optional, Flag.withDescription('Which CO2 jets blast, bit j for jet j, 0 to 63: 0 to 2 left from the centre out, 3 to 5 right')),
    jetsAt: firedAtFlag('jets-at', 'CO2 jets'),
    look: wordFlag('look', ScreenLook.literals).pipe(Flag.optional, Flag.withDescription('The LED wall’s look')),
    motif: wordFlag('motif', ScreenMotif.literals).pipe(Flag.optional, Flag.withDescription('The LED wall’s graphic over the look')),
    motifLevel: schemaFlag(Primitive.Finite, 'motif-level', Level).pipe(Flag.optional, Flag.withDescription('How strongly the graphic shows, 0 to 1')),
    primary: colourFlag('primary', 'The key colour: the apron, the Rails, the screens’ highlights'),
    screenPrimary: colourFlag('screen-primary', 'The LED wall’s highlights, the key colour where not given'),
    screenSecondary: colourFlag('screen-secondary', 'The LED wall’s depths, the accent colour where not given'),
    secondary: colourFlag('secondary', 'The accent colour: the rear truss, the ladders, the back row, the screens’ depths'),
    smokeBedAt: firedAtFlag('smoke-bed-at', 'smoke machines upstage and in the wings'),
    smokeColumnsAt: firedAtFlag('smoke-columns-at', 'smoke machines along the stage lip'),
    sparksAt: firedAtFlag('sparks-at', 'sparks'),
    tempo: schemaFlag(Primitive.Finite, 'tempo', ClockTempo).pipe(Flag.optional, Flag.withDescription('The tempo the Looks read, 0 to 300 beats per minute')),
    wallLevel: schemaFlag(Primitive.Finite, 'wall-level', Level).pipe(Flag.optional, Flag.withDescription('The LED walls’ master level, 0 to 1 of their full white; the show runs at 0.12')),
    webSocket: webSocketFlag,
  },
  setShow,
).pipe(Command.withDescription('Program the show’s state beside the Rig until released (release --channel show); a programmed Act plays its Looks'));
