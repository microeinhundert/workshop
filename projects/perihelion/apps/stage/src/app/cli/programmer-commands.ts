import {
  AnimationRotationSpeed,
  BeamDegrees,
  BladeAngle,
  ColourWheelSlot,
  Degrees,
  FIXTURE_GROUP_SIZES,
  FixtureGroup,
  FixtureId,
  FixtureIndex,
  FlownIndex,
  FocusDistance,
  FramingRotation,
  GapColumn,
  GoboRotationSpeed,
  GoboWheelSpeed,
  LaserBank,
  LaserCue,
  LaserIndex,
  LaserPattern,
  Level,
  LightColour,
  PanDegrees,
  Prism,
  PrismRotationSpeed,
  RailIndex,
  RotatingGoboSlot,
  ShutterMode,
  StaticGoboSlot,
  StrobeRate,
  TiltDegrees,
  TrussHeight,
  TrussTiltDegrees,
} from '@microeinhundert/perihelion-remote-control';
import { Array, Console, Effect, Function, Option, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { colourFlag } from '#src/app/cli/colour-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { showCommand } from '#src/app/cli/show-command.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';
import { type BladeParts, framingOf } from '#src/shared/model/framing-blades.ts';
import { type FixtureTarget, type LaserTarget, requireFixtureEntry, requireLaserEntry, requireTrussesCommand, type TrussTarget } from '#src/shared/model/programmer-targets.ts';

/**
 * A channel as its flag gives it, none where the flag is not given.
 */
const given = <Value, Encoded>(schema: Schema.Codec<Value, Encoded>) => {
  return Schema.OptionFromOptionalKey(Schema.toType(schema));
};

/**
 * The channels of a moving head as its flags give them, each none where it is not given, written as the client's
 * parameters with only those given; the framing blades come apart, by their edge.
 */
const FixtureChannels = Schema.Struct({
  animationWheel: given(Level),
  animationWheelSpeed: given(AnimationRotationSpeed),
  color: given(LightColour),
  colorWheel: given(ColourWheelSlot),
  cto: given(Level),
  cyan: given(Level),
  dimmer: given(Level),
  focusDistance: given(FocusDistance),
  framingRotation: given(FramingRotation),
  heavyFrost: given(Level),
  iris: given(Level),
  lightFrost: given(Level),
  magenta: given(Level),
  moveSpeed: given(Level),
  pan: given(PanDegrees),
  prism: given(Prism),
  prismAngle: given(Degrees),
  prismSpeed: given(PrismRotationSpeed),
  rotatingGobo: given(RotatingGoboSlot),
  rotatingGoboAngle: given(Degrees),
  rotatingGoboSpeed: given(GoboRotationSpeed),
  shutter: given(Level),
  shutterMode: given(ShutterMode),
  staticGobo: given(StaticGoboSlot),
  staticGoboSpeed: given(GoboWheelSpeed),
  strobeRate: given(StrobeRate),
  tilt: given(TiltDegrees),
  yellow: given(Level),
  zoom: given(BeamDegrees),
});

/**
 * Where a truss hangs as its flags give it, written as the client's parameters with only the fields given.
 */
const TrussPosition = Schema.Struct({
  height: given(TrussHeight),
  tilt: given(TrussTiltDegrees),
  travel: given(Level),
});

/**
 * A laser projector's look as its flags give it, written as the client's parameters with only the fields given.
 */
const LaserLook = Schema.Struct({
  color: given(LightColour),
  cue: given(LaserCue),
  cueLevel: given(Level),
  cuePhase: given(Degrees),
  isCued: given(Schema.Boolean),
  level: given(Level),
  pattern: given(LaserPattern),
  phase: given(Degrees),
});

/**
 * Writes a moving head's channels as the client's parameters; values the flags already read always write.
 */
const fixtureParameters = Schema.encodeEffect(FixtureChannels);

/**
 * Writes where a truss hangs as the client's parameters.
 */
const trussParameters = Schema.encodeEffect(TrussPosition);

/**
 * Writes a laser projector's look as the client's parameters.
 */
const laserParameters = Schema.encodeEffect(LaserLook);

/**
 * The four framing blades as their flags give them, by their edge of the gate as the head looks down its beam.
 */
interface BladeFlags {
  readonly blades: {
    readonly bottom: BladeParts;
    readonly left: BladeParts;
    readonly right: BladeParts;
    readonly top: BladeParts;
  };
}

/**
 * Programs a moving head's channels on the Fixtures the flags name.
 */
const setFixtures = Effect.fn('setFixtures')(function* ({ blades, group, id, index, webSocket, ...channels }: BladeFlags & ConnectionFlags & FixtureTarget & typeof FixtureChannels.Type) {
  const written = yield* fixtureParameters(channels).pipe(Effect.orDie);

  const parameters = Option.match(framingOf([blades.top, blades.right, blades.bottom, blades.left]), {
    onNone: Function.constant(written),
    onSome: (framing) => {
      return {
        ...written,
        framing,
      };
    },
  });

  const target = {
    group,
    id,
    index,
  };

  const entry = yield* Effect.fromResult(requireFixtureEntry(target, parameters));

  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setFixtures({
      fixtures: [entry],
    });
  });
  yield* Console.log('programmed the Fixtures');
});

/**
 * The two flags of one framing blade, by its edge of the gate, each settable alone as the prism's are: how far it is
 * in (`--blade-top`) and its angle (`--blade-top-angle`).
 */
const bladeFlags = (edge: string) => {
  return {
    angle: schemaFlag(Primitive.Finite, `blade-${edge}-angle`, BladeAngle).pipe(Flag.optional, Flag.withDescription(`The ${edge} framing blade’s angle against its edge, -30 to 30 degrees`)),
    insertion: schemaFlag(Primitive.Finite, `blade-${edge}`, Level).pipe(Flag.optional, Flag.withDescription(`How far the ${edge} framing blade is in, 0 (out) to 1 (past the centre)`)),
  };
};

/**
 * The groups in the Rig's order with the heads each holds, as the flags' help names them.
 */
const GROUP_SIZES = Array.join(
  Array.map(FixtureGroup.literals, (group) => {
    return `${group} ${FIXTURE_GROUP_SIZES.get(group)}`;
  }),
  ', ',
);

/**
 * `remote set-fixtures`: programs a moving head's channels on one Fixture, one of a group or a whole group.
 */
const setFixturesCommand = Command.make(
  'set-fixtures',
  {
    animationWheel: schemaFlag(Primitive.Finite, 'animation-wheel', Level).pipe(Flag.optional, Flag.withDescription('How far the animation wheel is in the beam, 0 to 1')),
    animationWheelSpeed: schemaFlag(Primitive.Finite, 'animation-wheel-speed', AnimationRotationSpeed).pipe(Flag.optional, Flag.withDescription('The animation wheel’s rotation, -360 to 360 degrees a second')),
    blades: {
      bottom: bladeFlags('bottom'),
      left: bladeFlags('left'),
      right: bladeFlags('right'),
      top: bladeFlags('top'),
    },
    color: colourFlag('color', 'The colour, which the stage turns into the cyan, magenta and yellow flags (a flag given beside it wins)'),
    colorWheel: schemaFlag(Primitive.Finite, 'color-wheel', ColourWheelSlot).pipe(Flag.optional, Flag.withDescription('The colour wheel, 0 (open) to 5 slots; a fraction splits two neighbours')),
    cto: schemaFlag(Primitive.Finite, 'cto', Level).pipe(Flag.optional, Flag.withDescription('The colour temperature correction, 0 (the source’s white) to 1 (the warmest)')),
    cyan: schemaFlag(Primitive.Finite, 'cyan', Level).pipe(Flag.optional, Flag.withDescription('The cyan flag, 0 (out) to 1 (fully in)')),
    dimmer: schemaFlag(Primitive.Finite, 'dimmer', Level).pipe(Flag.optional, Flag.withDescription('The dimmer, 0 (dark) to 1 (full)')),
    focusDistance: schemaFlag(Primitive.Finite, 'focus-distance', FocusDistance).pipe(Flag.optional, Flag.withDescription('The distance the image is sharp at, 2 to 100 metres')),
    framingRotation: schemaFlag(Primitive.Finite, 'framing-rotation', FramingRotation).pipe(Flag.optional, Flag.withDescription('The whole framing module’s rotation, -60 to 60 degrees')),
    group: wordFlag('group', FixtureGroup.literals).pipe(Flag.optional, Flag.withDescription(`The group to program, all of it unless --index names one; its heads: ${GROUP_SIZES}`)),
    heavyFrost: schemaFlag(Primitive.Finite, 'heavy-frost', Level).pipe(Flag.optional, Flag.withDescription('The heavy frost, 0 (out) to 1 (fully in)')),
    id: schemaFlag(Primitive.Int, 'id', FixtureId).pipe(Flag.optional, Flag.withDescription('The one Fixture to program by its id, 0 to 497')),
    index: schemaFlag(Primitive.Int, 'index', FixtureIndex).pipe(Flag.optional, Flag.withDescription('The Fixture of the --group to program, from 0 to one less than its heads')),
    iris: schemaFlag(Primitive.Finite, 'iris', Level).pipe(Flag.optional, Flag.withDescription('The iris, 0 (closed to its smallest) to 1 (open)')),
    lightFrost: schemaFlag(Primitive.Finite, 'light-frost', Level).pipe(Flag.optional, Flag.withDescription('The light frost, 0 (out) to 1 (fully in)')),
    magenta: schemaFlag(Primitive.Finite, 'magenta', Level).pipe(Flag.optional, Flag.withDescription('The magenta flag, 0 (out) to 1 (fully in)')),
    moveSpeed: schemaFlag(Primitive.Finite, 'move-speed', Level).pipe(Flag.optional, Flag.withDescription('How fast pan and tilt move, 0 to 1 of the head’s fastest')),
    pan: schemaFlag(Primitive.Finite, 'pan', PanDegrees).pipe(Flag.optional, Flag.withDescription('The pan, -270 to 270 degrees; 0 faces the audience (join a negative with =, as --pan=-90)')),
    prism: wordFlag('prism', Prism.literals).pipe(Flag.optional, Flag.withDescription('The prism in the beam')),
    prismAngle: schemaFlag(Primitive.Finite, 'prism-angle', Degrees).pipe(Flag.optional, Flag.withDescription('The prism’s index angle, degrees, a turn is 360')),
    prismSpeed: schemaFlag(Primitive.Finite, 'prism-speed', PrismRotationSpeed).pipe(Flag.optional, Flag.withDescription('The prism’s rotation, -600 to 600 degrees a second; 0 holds the index')),
    rotatingGobo: schemaFlag(Primitive.Int, 'rotating-gobo', RotatingGoboSlot).pipe(Flag.optional, Flag.withDescription('The rotating gobo wheel’s slot, 0 (open) to 6')),
    rotatingGoboAngle: schemaFlag(Primitive.Finite, 'rotating-gobo-angle', Degrees).pipe(Flag.optional, Flag.withDescription('The rotating gobo’s index angle, degrees, a turn is 360')),
    rotatingGoboSpeed: schemaFlag(Primitive.Finite, 'rotating-gobo-speed', GoboRotationSpeed).pipe(Flag.optional, Flag.withDescription('The rotating gobo’s rotation, -600 to 600 degrees a second; 0 holds the index')),
    shutter: schemaFlag(Primitive.Finite, 'shutter', Level).pipe(Flag.optional, Flag.withDescription('The shutter, 0 (closed) to 1 (open)')),
    shutterMode: wordFlag('shutter-mode', ShutterMode.literals).pipe(Flag.optional, Flag.withDescription('How the shutter runs')),
    staticGobo: schemaFlag(Primitive.Finite, 'static-gobo', StaticGoboSlot).pipe(Flag.optional, Flag.withDescription('The static gobo wheel, 0 (open) to 6 slots; a fraction stands between two gobos')),
    staticGoboSpeed: schemaFlag(Primitive.Finite, 'static-gobo-speed', GoboWheelSpeed).pipe(Flag.optional, Flag.withDescription('The static gobo wheel’s rotation, -10 to 10 slots a second')),
    strobeRate: schemaFlag(Primitive.Finite, 'strobe-rate', StrobeRate).pipe(Flag.optional, Flag.withDescription('The strobe rate, 0 to 20 flashes a second, for a strobing --shutter-mode')),
    tilt: schemaFlag(Primitive.Finite, 'tilt', TiltDegrees).pipe(Flag.optional, Flag.withDescription('The tilt, degrees from 0 (straight out of the base) to 180; 90 is level, the head stops at 135')),
    webSocket: webSocketFlag,
    yellow: schemaFlag(Primitive.Finite, 'yellow', Level).pipe(Flag.optional, Flag.withDescription('The yellow flag, 0 (out) to 1 (fully in)')),
    zoom: schemaFlag(Primitive.Finite, 'zoom', BeamDegrees).pipe(Flag.optional, Flag.withDescription('The zoom, the beam’s full angle, 5 to 55 degrees')),
  },
  setFixtures,
).pipe(Command.withDescription('Program moving heads, which hold the values given until released (release --channel fixtures)'));

/**
 * Programs where the truss the flags name hangs.
 */
const setTrusses = Effect.fn('setTrusses')(function* ({ flown, rail, webSocket, ...position }: ConnectionFlags & TrussTarget & typeof TrussPosition.Type) {
  const parameters = yield* trussParameters(position).pipe(Effect.orDie);

  const target = {
    flown,
    rail,
  };

  const command = yield* Effect.fromResult(requireTrussesCommand(target, parameters));

  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setTrusses(command);
  });
  yield* Console.log('programmed the truss');
});

/**
 * `remote set-trusses`: programs where a Rail or a Flown batten hangs.
 */
const setTrussesCommand = Command.make(
  'set-trusses',
  {
    flown: schemaFlag(Primitive.Int, 'flown', FlownIndex).pipe(Flag.optional, Flag.withDescription('The Flown batten over the audience to program, 0 to 19')),
    height: schemaFlag(Primitive.Finite, 'height', TrussHeight).pipe(Flag.optional, Flag.withDescription('The height of its centre above the hall floor, metres from 0 to 30')),
    rail: schemaFlag(Primitive.Int, 'rail', RailIndex).pipe(Flag.optional, Flag.withDescription('The Rail over the stage to program, 0 to 6 from the audience’s left')),
    tilt: schemaFlag(Primitive.Finite, 'tilt', TrussTiltDegrees).pipe(Flag.optional, Flag.withDescription('The tilt, degrees from -45 to 45; positive raises the end on the audience’s right')),
    travel: schemaFlag(Primitive.Finite, 'travel', Level).pipe(Flag.optional, Flag.withDescription('How far a Flown batten has come down, 0 (flown out) to 1 (low trim); a Rail takes none')),
    webSocket: webSocketFlag,
  },
  setTrusses,
).pipe(Command.withDescription('Program where a truss hangs, its Fixtures moving with it, until released (release --channel trusses)'));

/**
 * Programs the look of the laser projectors the flags name.
 */
const setLasers = Effect.fn('setLasers')(function* ({ bank, gap, index, webSocket, ...look }: ConnectionFlags & LaserTarget & typeof LaserLook.Type) {
  const parameters = yield* laserParameters(look).pipe(Effect.orDie);

  const target = {
    bank,
    gap,
    index,
  };

  const entry = yield* Effect.fromResult(requireLaserEntry(target, parameters));

  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setLasers({
      lasers: [entry],
    });
  });
  yield* Console.log('programmed the lasers');
});

/**
 * `remote set-lasers`: programs the look of one laser projector, a bank or a gap column.
 */
const setLasersCommand = Command.make(
  'set-lasers',
  {
    bank: wordFlag('bank', LaserBank.literals).pipe(Flag.optional, Flag.withDescription('Every projector of a bank: the low pair, the wing pair, the upper pair or the gap columns’ twenty')),
    color: colourFlag('color', 'The colour'),
    cue: wordFlag('cue', LaserCue.literals).pipe(Flag.optional, Flag.withDescription('The answer Cue’s laser look')),
    cueLevel: schemaFlag(Primitive.Finite, 'cue-level', Level).pipe(Flag.optional, Flag.withDescription('How far the Cue’s look has taken over the beams, 0 to 1')),
    cuePhase: schemaFlag(Primitive.Finite, 'cue-phase', Degrees).pipe(Flag.optional, Flag.withDescription('The Cue look’s movement, degrees')),
    gap: schemaFlag(Primitive.Int, 'gap', GapColumn).pipe(Flag.optional, Flag.withDescription('The two projectors of a gap column, 0 to 9 from the audience’s left (with --bank, only gaps)')),
    index: schemaFlag(Primitive.Int, 'index', LaserIndex).pipe(Flag.optional, Flag.withDescription('The one projector, 0 to 25: the low pair, the wing pair, the upper pair, each left first, then the gap columns’ from the left, lower first')),
    isCued: Flag.Boolean('cued').pipe(Flag.optional, Flag.withDescription('Whether the answer Cue’s look runs on it (--no-cued: not)')),
    level: schemaFlag(Primitive.Finite, 'level', Level).pipe(Flag.optional, Flag.withDescription('The output, 0 to 1')),
    pattern: wordFlag('pattern', LaserPattern.literals).pipe(Flag.optional, Flag.withDescription('The fan it draws')),
    phase: schemaFlag(Primitive.Finite, 'phase', Degrees).pipe(Flag.optional, Flag.withDescription('The pattern’s movement, degrees')),
    webSocket: webSocketFlag,
  },
  setLasers,
).pipe(Command.withDescription('Program the look of a laser projector, a bank or a gap column until released (release --channel lasers)'));

/**
 * The commands of the programmer: the show's state, the Fixtures, the trusses and the lasers.
 */
export const programmerCommands = [showCommand, setFixturesCommand, setTrussesCommand, setLasersCommand];
