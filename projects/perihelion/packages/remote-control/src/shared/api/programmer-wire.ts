import { Function, Schema, Struct } from 'effect';

import { WireChannelColour, wireCounts, wireNumbers } from '#src/shared/api/channel-wire.ts';
import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { wireSelection } from '#src/shared/api/selection-wire.ts';
import { ANGLE, ANIMATION_SPEED, BEAM, BLADE, COLOUR_WHEEL, FOCUS, FRAMING, GOBO_SPEED, GOBO_WHEEL_SPEED, LEVEL, PAN, PRISM_SPEED, STATIC_GOBO, STROBE_RATE, TILT } from '#src/shared/model/channel-measures.ts';
import { FixtureGroup } from '#src/shared/model/fixture-groups.ts';
import { FixtureParameters, FRAMING_BLADE_COUNT, FramingBlade, Prism, ShutterMode } from '#src/shared/model/fixture-parameters.ts';
import { FixtureEntry, FixtureId, FixtureIndex } from '#src/shared/model/fixtures-command.ts';
import { RotatingGoboSlot } from '#src/shared/model/head-measures.ts';
import { Selection } from '#src/shared/model/selection.ts';

/**
 * `EPerihelionFixtureGroup` by the names Remote Control reads and writes.
 */
const WireFixtureGroup = Schema.Literals(['Apron', 'RearTruss', 'Rails', 'Ladders', 'BackRow', 'FlownFront', 'FlownSecond', 'FlownThird', 'FlownRear', 'GapColumns']).transform(FixtureGroup.literals);

/**
 * `EPerihelionShutterMode` by the names Remote Control reads and writes.
 */
const WireShutterMode = Schema.Literals(['Steady', 'Strobe', 'RandomStrobe', 'PulseClose', 'PulseOpen']).transform(ShutterMode.literals);

/**
 * `EPerihelionPrism` by the names Remote Control reads and writes.
 */
const WirePrism = Schema.Literals(['None', 'Circular', 'Linear']).transform(Prism.literals);

/**
 * `FPerihelionFramingBlade`, one framing blade.
 */
const WireFramingBlade = FramingBlade.mapFields(
  Struct.evolve({
    angle: Function.constant(wireNumbers(BLADE)),
    insertion: Function.constant(wireNumbers(LEVEL)),
  }),
).pipe(
  Schema.encodeKeys({
    angle: 'Angle',
    insertion: 'Insertion',
  }),
);

/**
 * `FPerihelionFixtureParameters`, a moving head's channels: those of a word each a `TOptional`, the others and the
 * framing blades plain structs and a plain list, which the stage reads as empty where they are left out.
 */
const WireFixtureParameters = FixtureParameters.mapFields(
  Struct.evolve({
    animationWheel: Function.constant(wireNumbers(LEVEL)),
    animationWheelSpeed: Function.constant(wireNumbers(ANIMATION_SPEED)),
    color: Function.constant(WireChannelColour),
    colorWheel: Function.constant(wireNumbers(COLOUR_WHEEL)),
    cto: Function.constant(wireNumbers(LEVEL)),
    cyan: Function.constant(wireNumbers(LEVEL)),
    dimmer: Function.constant(wireNumbers(LEVEL)),
    focusDistance: Function.constant(wireNumbers(FOCUS)),
    framing: Function.constant(Schema.optionalKey(Schema.Array(WireFramingBlade).check(Schema.isMaxLength(FRAMING_BLADE_COUNT)))),
    framingRotation: Function.constant(wireNumbers(FRAMING)),
    heavyFrost: Function.constant(wireNumbers(LEVEL)),
    iris: Function.constant(wireNumbers(LEVEL)),
    lightFrost: Function.constant(wireNumbers(LEVEL)),
    magenta: Function.constant(wireNumbers(LEVEL)),
    moveSpeed: Function.constant(wireNumbers(LEVEL)),
    pan: Function.constant(wireNumbers(PAN)),
    prism: Function.constant(deskOptional('Prism', WirePrism)),
    prismAngle: Function.constant(wireNumbers(ANGLE)),
    prismSpeed: Function.constant(wireNumbers(PRISM_SPEED)),
    rotatingGobo: Function.constant(wireCounts(RotatingGoboSlot)),
    rotatingGoboAngle: Function.constant(wireNumbers(ANGLE)),
    rotatingGoboSpeed: Function.constant(wireNumbers(GOBO_SPEED)),
    shutter: Function.constant(wireNumbers(LEVEL)),
    shutterMode: Function.constant(deskOptional('ShutterMode', WireShutterMode)),
    staticGobo: Function.constant(wireNumbers(STATIC_GOBO)),
    staticGoboSpeed: Function.constant(wireNumbers(GOBO_WHEEL_SPEED)),
    strobeRate: Function.constant(wireNumbers(STROBE_RATE)),
    tilt: Function.constant(wireNumbers(TILT)),
    yellow: Function.constant(wireNumbers(LEVEL)),
    zoom: Function.constant(wireNumbers(BEAM)),
  }),
).pipe(
  Schema.encodeKeys({
    animationWheel: 'AnimationWheel',
    animationWheelSpeed: 'AnimationWheelSpeed',
    color: 'Color',
    colorWheel: 'ColorWheel',
    cto: 'Cto',
    cyan: 'Cyan',
    dimmer: 'Dimmer',
    focusDistance: 'FocusDistance',
    framing: 'Framing',
    framingRotation: 'FramingRotation',
    heavyFrost: 'HeavyFrost',
    iris: 'Iris',
    lightFrost: 'LightFrost',
    magenta: 'Magenta',
    moveSpeed: 'MoveSpeed',
    pan: 'Pan',
    prism: 'Prism',
    prismAngle: 'PrismAngle',
    prismSpeed: 'PrismSpeed',
    rotatingGobo: 'RotatingGobo',
    rotatingGoboAngle: 'RotatingGoboAngle',
    rotatingGoboSpeed: 'RotatingGoboSpeed',
    shutter: 'Shutter',
    shutterMode: 'ShutterMode',
    staticGobo: 'StaticGobo',
    staticGoboSpeed: 'StaticGoboSpeed',
    strobeRate: 'StrobeRate',
    tilt: 'Tilt',
    yellow: 'Yellow',
    zoom: 'Zoom',
  }),
);

/**
 * `FPerihelionFixtures`, the command of `SetFixtures`, whose entries (`FPerihelionFixture`) name their Fixtures by
 * optional fields. Each entry keeps the domain's check of its index, which reads the same type on both sides.
 */
export const WireFixtures = Schema.Struct({
  fixtures: Schema.Array(
    FixtureEntry.mapFields(
      Struct.evolve({
        group: Function.constant(deskOptional('Group', WireFixtureGroup)),
        id: Function.constant(deskOptional('Id', FixtureId)),
        index: Function.constant(deskOptional('Index', FixtureIndex)),
        parameters: Function.constant(WireFixtureParameters),
        selection: Function.constant(Schema.optionalKey(wireSelection(Selection))),
      }),
      {
        unsafePreserveChecks: true,
      },
    ).pipe(
      Schema.encodeKeys({
        group: 'Group',
        id: 'Id',
        index: 'Index',
        parameters: 'Parameters',
        selection: 'Selection',
      }),
    ),
  ),
}).pipe(
  Schema.encodeKeys({
    fixtures: 'Fixtures',
  }),
);
