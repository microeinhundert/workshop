// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import {
  FIXTURE_GROUP_SIZES,
  type FixtureEntry,
  FixtureGroup,
  FixtureId,
  FixtureIndex,
  FixtureParameters,
  FramingBlade,
  GapColumn,
  LaserBank,
  type LaserEntry,
  LaserIndex,
  LaserParameters,
  LaserPattern,
  Prism,
  ShutterMode,
} from '@microeinhundert/perihelion-remote-control';
import { Array, Console, Effect, Function, Option, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { CHANNEL_HELP, channelColourFlag, channelFlag } from '#src/app/cli/channel-flag.ts';
import { given } from '#src/app/cli/given-flag.ts';
import { pixelLinesCommand } from '#src/app/cli/pixel-lines-command.ts';
import { type ConnectionFlags, onStage, printProgrammed, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { HEAD_FLAGS, LASER_FLAGS, selectionOf, type SelectionRules } from '#src/app/cli/selection-flags.ts';
import { showCommand } from '#src/app/cli/show-command.ts';
import { strobesCommand } from '#src/app/cli/strobes-command.ts';
import { setTrussesCommand } from '#src/app/cli/trusses-command.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';
import { type BladeParts, framingOf } from '#src/features/remote/model/framing-blades.ts';
import { fieldOf, type FixtureTarget, type LaserTarget, type Programmed, requireFixtureEntry, requireLaserEntry } from '#src/features/remote/model/programmer-targets.ts';

/**
 * The channels of a moving head as its flags give them, each none where it is not given, written as the client's
 * parameters with only those given; the framing blades come apart, by their edge.
 */
const FixtureChannels = Schema.Struct({
  animationWheel: given(FixtureParameters.fields.animationWheel.schema),
  animationWheelSpeed: given(FixtureParameters.fields.animationWheelSpeed.schema),
  color: given(FixtureParameters.fields.color.schema),
  colorWheel: given(FixtureParameters.fields.colorWheel.schema),
  cto: given(FixtureParameters.fields.cto.schema),
  cyan: given(FixtureParameters.fields.cyan.schema),
  dimmer: given(FixtureParameters.fields.dimmer.schema),
  focusDistance: given(FixtureParameters.fields.focusDistance.schema),
  framingRotation: given(FixtureParameters.fields.framingRotation.schema),
  heavyFrost: given(FixtureParameters.fields.heavyFrost.schema),
  iris: given(FixtureParameters.fields.iris.schema),
  lightFrost: given(FixtureParameters.fields.lightFrost.schema),
  magenta: given(FixtureParameters.fields.magenta.schema),
  moveSpeed: given(FixtureParameters.fields.moveSpeed.schema),
  pan: given(FixtureParameters.fields.pan.schema),
  prism: given(Prism),
  prismAngle: given(FixtureParameters.fields.prismAngle.schema),
  prismSpeed: given(FixtureParameters.fields.prismSpeed.schema),
  rotatingGobo: given(FixtureParameters.fields.rotatingGobo.schema),
  rotatingGoboAngle: given(FixtureParameters.fields.rotatingGoboAngle.schema),
  rotatingGoboSpeed: given(FixtureParameters.fields.rotatingGoboSpeed.schema),
  shutter: given(FixtureParameters.fields.shutter.schema),
  shutterMode: given(ShutterMode),
  staticGobo: given(FixtureParameters.fields.staticGobo.schema),
  staticGoboSpeed: given(FixtureParameters.fields.staticGoboSpeed.schema),
  strobeRate: given(FixtureParameters.fields.strobeRate.schema),
  tilt: given(FixtureParameters.fields.tilt.schema),
  yellow: given(FixtureParameters.fields.yellow.schema),
  zoom: given(FixtureParameters.fields.zoom.schema),
});

/**
 * A laser projector's look as its flags give it, written as the client's parameters with only the fields given.
 */
const LaserLook = Schema.Struct({
  beams: given(LaserParameters.fields.beams.schema),
  color: given(LaserParameters.fields.color.schema),
  fill: given(LaserParameters.fields.fill.schema),
  height: given(LaserParameters.fields.height.schema),
  level: given(LaserParameters.fields.level.schema),
  pan: given(LaserParameters.fields.pan.schema),
  pattern: given(LaserPattern),
  phase: given(LaserParameters.fields.phase.schema),
  roll: given(LaserParameters.fields.roll.schema),
  tilt: given(LaserParameters.fields.tilt.schema),
  width: given(LaserParameters.fields.width.schema),
});

/**
 * Writes a moving head's channels as the client's parameters; values the flags already read always write.
 */
const fixtureParameters = Schema.encodeEffect(FixtureChannels);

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
 * The rules of the selection as their flags give them.
 */
interface SelectionFlags {
  readonly selection: SelectionRules;
}

/**
 * Programs a moving head's channels on the Fixtures the flags name.
 */
const setFixtures = Effect.fn('setFixtures')(function* ({ blades, group, id, index, selection: rules, webSocket, ...channels }: BladeFlags & ConnectionFlags & FixtureTarget & SelectionFlags & typeof FixtureChannels.Type) {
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

  const selection = yield* selectionOf(rules);

  const programmed: Programmed<FixtureEntry> = {
    parameters,
    ...fieldOf('selection', selection),
  };

  const entry = yield* Effect.fromResult(requireFixtureEntry(target, programmed));

  const answer = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setFixtures({
      fixtures: [entry],
    });
  });

  yield* printProgrammed('Fixtures', answer);
});

/**
 * The two flags of one framing blade, by its edge of the gate, each settable alone as
 * the prism's are: how far it is in (`--blade-top`) and its angle (`--blade-top-angle`).
 */
const bladeFlags = (edge: string) => {
  return {
    angle: channelFlag(Primitive.Finite, `blade-${edge}-angle`, FramingBlade.fields.angle.schema).pipe(Flag.withDescription(`The ${edge} framing blade’s angle against its edge, -30 to 30 degrees`)),
    insertion: channelFlag(Primitive.Finite, `blade-${edge}`, FramingBlade.fields.insertion.schema).pipe(Flag.withDescription(`How far the ${edge} framing blade is in, 0 (out) to 1 (past the centre)`)),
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
    animationWheel: channelFlag(Primitive.Finite, 'animation-wheel', FixtureParameters.fields.animationWheel.schema).pipe(Flag.withDescription('How far the animation wheel is in the beam, 0 to 1')),
    animationWheelSpeed: channelFlag(Primitive.Finite, 'animation-wheel-speed', FixtureParameters.fields.animationWheelSpeed.schema).pipe(Flag.withDescription('The animation wheel’s rotation, -360 to 360 degrees a second')),
    blades: {
      bottom: bladeFlags('bottom'),
      left: bladeFlags('left'),
      right: bladeFlags('right'),
      top: bladeFlags('top'),
    },
    color: channelColourFlag('color', FixtureParameters.fields.color.schema).pipe(
      Flag.withDescription('The colour, which the stage turns into the cyan, magenta and yellow flags (a flag given beside it wins), linear red,green,blue each 0 to 1, such as 1,0.1,0.05, or the name of the preset it follows, such as Accent'),
    ),
    colorWheel: channelFlag(Primitive.Finite, 'color-wheel', FixtureParameters.fields.colorWheel.schema).pipe(Flag.withDescription('The colour wheel, 0 (open) to 5 slots; a fraction splits two neighbours')),
    cto: channelFlag(Primitive.Finite, 'cto', FixtureParameters.fields.cto.schema).pipe(Flag.withDescription('The colour temperature correction, 0 (the source’s white) to 1 (the warmest)')),
    cyan: channelFlag(Primitive.Finite, 'cyan', FixtureParameters.fields.cyan.schema).pipe(Flag.withDescription('The cyan flag, 0 (out) to 1 (fully in)')),
    dimmer: channelFlag(Primitive.Finite, 'dimmer', FixtureParameters.fields.dimmer.schema).pipe(Flag.withDescription('The dimmer, 0 (dark) to 1 (full); the light goes by its square')),
    focusDistance: channelFlag(Primitive.Finite, 'focus-distance', FixtureParameters.fields.focusDistance.schema).pipe(Flag.withDescription('The distance the image is sharp at, 2 to 100 metres')),
    framingRotation: channelFlag(Primitive.Finite, 'framing-rotation', FixtureParameters.fields.framingRotation.schema).pipe(Flag.withDescription('The whole framing module’s rotation, -60 to 60 degrees')),
    group: wordFlag('group', FixtureGroup.literals).pipe(Flag.optional, Flag.withDescription(`The group to program, all of it unless --index names one; its heads: ${GROUP_SIZES}`)),
    heavyFrost: channelFlag(Primitive.Finite, 'heavy-frost', FixtureParameters.fields.heavyFrost.schema).pipe(Flag.withDescription('The heavy frost, 0 (out) to 1 (fully in)')),
    id: schemaFlag(Primitive.Int, 'id', FixtureId).pipe(Flag.optional, Flag.withDescription('The one Fixture to program by its id, 0 to 497')),
    index: schemaFlag(Primitive.Int, 'index', FixtureIndex).pipe(Flag.optional, Flag.withDescription('The Fixture of the --group to program, from 0 to one less than its heads')),
    iris: channelFlag(Primitive.Finite, 'iris', FixtureParameters.fields.iris.schema).pipe(Flag.withDescription('The iris, 0 (closed to its smallest) to 1 (open)')),
    lightFrost: channelFlag(Primitive.Finite, 'light-frost', FixtureParameters.fields.lightFrost.schema).pipe(Flag.withDescription('The light frost, 0 (out) to 1 (fully in)')),
    magenta: channelFlag(Primitive.Finite, 'magenta', FixtureParameters.fields.magenta.schema).pipe(Flag.withDescription('The magenta flag, 0 (out) to 1 (fully in)')),
    moveSpeed: channelFlag(Primitive.Finite, 'move-speed', FixtureParameters.fields.moveSpeed.schema).pipe(Flag.withDescription('How fast pan and tilt move, 0 to 1 of the head’s fastest')),
    pan: channelFlag(Primitive.Finite, 'pan', FixtureParameters.fields.pan.schema).pipe(Flag.withDescription('The pan, -270 to 270 degrees; 0 faces the audience')),
    prism: wordFlag('prism', Prism.literals).pipe(Flag.optional, Flag.withDescription('The prism in the beam')),
    prismAngle: channelFlag(Primitive.Finite, 'prism-angle', FixtureParameters.fields.prismAngle.schema).pipe(Flag.withDescription('The prism’s index angle, degrees, a turn is 360')),
    prismSpeed: channelFlag(Primitive.Finite, 'prism-speed', FixtureParameters.fields.prismSpeed.schema).pipe(Flag.withDescription('The prism’s rotation, -600 to 600 degrees a second; 0 holds the index')),
    rotatingGobo: channelFlag(Primitive.Int, 'rotating-gobo', FixtureParameters.fields.rotatingGobo.schema).pipe(Flag.withDescription('The rotating gobo wheel’s slot, 0 (open) to 6')),
    rotatingGoboAngle: channelFlag(Primitive.Finite, 'rotating-gobo-angle', FixtureParameters.fields.rotatingGoboAngle.schema).pipe(Flag.withDescription('The rotating gobo’s index angle, degrees, a turn is 360')),
    rotatingGoboSpeed: channelFlag(Primitive.Finite, 'rotating-gobo-speed', FixtureParameters.fields.rotatingGoboSpeed.schema).pipe(Flag.withDescription('The rotating gobo’s rotation, -600 to 600 degrees a second; 0 holds the index')),
    selection: HEAD_FLAGS,
    shutter: channelFlag(Primitive.Finite, 'shutter', FixtureParameters.fields.shutter.schema).pipe(Flag.withDescription('The shutter, 0 (closed) to 1 (open)')),
    shutterMode: wordFlag('shutter-mode', ShutterMode.literals).pipe(Flag.optional, Flag.withDescription('How the shutter runs')),
    staticGobo: channelFlag(Primitive.Finite, 'static-gobo', FixtureParameters.fields.staticGobo.schema).pipe(Flag.withDescription('The static gobo wheel, 0 (open) to 6 slots; a fraction stands between two gobos')),
    staticGoboSpeed: channelFlag(Primitive.Finite, 'static-gobo-speed', FixtureParameters.fields.staticGoboSpeed.schema).pipe(Flag.withDescription('The static gobo wheel’s rotation, -10 to 10 slots a second')),
    strobeRate: channelFlag(Primitive.Finite, 'strobe-rate', FixtureParameters.fields.strobeRate.schema).pipe(Flag.withDescription('The strobe rate, 0 to 20 flashes a second, for a strobing --shutter-mode')),
    tilt: channelFlag(Primitive.Finite, 'tilt', FixtureParameters.fields.tilt.schema).pipe(Flag.withDescription('The tilt, degrees from 0 (straight out of the base) to 180; 90 is level, the head stops at 135')),
    webSocket: webSocketFlag,
    yellow: channelFlag(Primitive.Finite, 'yellow', FixtureParameters.fields.yellow.schema).pipe(Flag.withDescription('The yellow flag, 0 (out) to 1 (fully in)')),
    zoom: channelFlag(Primitive.Finite, 'zoom', FixtureParameters.fields.zoom.schema).pipe(Flag.withDescription('The zoom, the beam’s full angle, 5 to 55 degrees')),
  },
  setFixtures,
).pipe(Command.withDescription(`Program moving heads, which hold the values given until released (release --channel fixtures). ${CHANNEL_HELP}`));

/**
 * Programs the look of the laser projectors the flags name.
 */
const setLasers = Effect.fn('setLasers')(function* ({ bank, gap, index, selection: rules, webSocket, ...look }: ConnectionFlags & LaserTarget & SelectionFlags & typeof LaserLook.Type) {
  const parameters = yield* laserParameters(look).pipe(Effect.orDie);

  const target = {
    bank,
    gap,
    index,
  };

  const selection = yield* selectionOf(rules);

  const programmed: Programmed<LaserEntry> = {
    parameters,
    ...fieldOf('selection', selection),
  };

  const entry = yield* Effect.fromResult(requireLaserEntry(target, programmed));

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
    beams: channelFlag(Primitive.Int, 'beams', LaserParameters.fields.beams.schema).pipe(Flag.withDescription('How many separate beams the figure is drawn as, 1 to 48; 0 scans it whole, a sheet or a tunnel')),
    color: channelColourFlag('color', LaserParameters.fields.color.schema).pipe(Flag.withDescription('The colour, linear red,green,blue each 0 to 1, such as 1,0.1,0.05, or the name of the preset it follows, such as Accent')),
    fill: channelFlag(Primitive.Finite, 'fill', LaserParameters.fields.fill.schema).pipe(Flag.withDescription('The share of the figure lit at once, 0 to 1; under 1 a lit stretch runs along it with --phase')),
    gap: schemaFlag(Primitive.Int, 'gap', GapColumn).pipe(Flag.optional, Flag.withDescription('The two projectors of a gap column, 0 to 9 from the audience’s left (with --bank, only gaps)')),
    height: channelFlag(Primitive.Finite, 'height', LaserParameters.fields.height.schema).pipe(Flag.withDescription('The figure’s height, 0 to 50 degrees; it bends a line into a wave')),
    index: schemaFlag(Primitive.Int, 'index', LaserIndex).pipe(Flag.optional, Flag.withDescription('The one projector, 0 to 25: the low pair, the wing pair, the upper pair, each left first, then the gap columns’ from the left, lower first')),
    level: channelFlag(Primitive.Finite, 'level', LaserParameters.fields.level.schema).pipe(Flag.withDescription('The output, 0 to 1')),
    pan: channelFlag(Primitive.Finite, 'pan', LaserParameters.fields.pan.schema).pipe(Flag.withDescription('Where the figure’s centre lies across the scan field, -25 to 25 degrees off the projector’s axis; positive to the audience’s right')),
    pattern: wordFlag('pattern', LaserPattern.literals).pipe(Flag.optional, Flag.withDescription('The figure it draws')),
    phase: channelFlag(Primitive.Finite, 'phase', LaserParameters.fields.phase.schema).pipe(Flag.withDescription('The figure’s movement, degrees, a turn is 360')),
    roll: channelFlag(Primitive.Finite, 'roll', LaserParameters.fields.roll.schema).pipe(Flag.withDescription('The figure’s turn about its centre, degrees; positive raises its end on the audience’s right')),
    selection: LASER_FLAGS,
    tilt: channelFlag(Primitive.Finite, 'tilt', LaserParameters.fields.tilt.schema).pipe(Flag.withDescription('Where the figure’s centre lies up the scan field, -25 to 25 degrees off the projector’s axis; positive up')),
    webSocket: webSocketFlag,
    width: channelFlag(Primitive.Finite, 'width', LaserParameters.fields.width.schema).pipe(Flag.withDescription('The figure’s width, 0 to 50 degrees')),
  },
  setLasers,
).pipe(Command.withDescription(`Program the look of a laser projector, a bank or a gap column until released (release --channel lasers). ${CHANNEL_HELP}`));

/**
 * The commands of the programmer: the show's state, the Fixtures,
 * the trusses, the lasers, the strobes and the pixel lines.
 */
export const programmerCommands = [showCommand, setFixturesCommand, setTrussesCommand, setLasersCommand, strobesCommand, pixelLinesCommand];
