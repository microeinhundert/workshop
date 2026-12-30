// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { FIXTURE_GROUP_SIZES, type FixtureEntry, FixtureGroup, FixtureId, FixtureIndex, FixtureParameters, FramingBlade, Prism, ShutterMode } from '@microeinhundert/perihelion-remote-control';
import { Array, Effect, Function, Option, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { CHANNEL_HELP, channelColourFlag, channelFlag } from '#src/app/cli/channel-flag.ts';
import { given } from '#src/app/cli/given-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { printProgrammed } from '#src/app/cli/remote-output.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { HEAD_FLAGS, type SelectionFlags, selectionOf } from '#src/app/cli/selection-flags.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';
import { type BladeParts, framingOf } from '#src/features/remote/model/framing-blades.ts';
import { fieldOf, type FixtureTarget, type Programmed, requireFixtureEntry } from '#src/features/remote/model/programmer-targets.ts';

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
 * Writes a moving head's channels as the client's parameters; values the flags already read always write.
 */
const fixtureParameters = Schema.encodeEffect(FixtureChannels);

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
export const setFixturesCommand = Command.make(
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
