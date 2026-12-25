import { Function, Schema, Struct } from 'effect';

import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { WireColour } from '#src/shared/api/stage-wire.ts';
import { Degrees, Level, TrussHeight, TrussTiltDegrees } from '#src/shared/model/desk-measures.ts';
import { FixtureParameters, FRAMING_BLADE_COUNT, FramingBlade, Prism, ShutterMode } from '#src/shared/model/fixture-parameters.ts';
import { FixtureEntry, FixtureGroup, FixtureId, FixtureIndex } from '#src/shared/model/fixtures-command.ts';
import {
  AnimationRotationSpeed,
  BeamDegrees,
  BladeAngle,
  ColourWheelSlot,
  FocusDistance,
  FramingRotation,
  GoboRotationSpeed,
  GoboWheelSpeed,
  PanDegrees,
  PrismRotationSpeed,
  RotatingGoboSlot,
  StaticGoboSlot,
  StrobeRate,
  TiltDegrees,
} from '#src/shared/model/head-measures.ts';
import { GapColumn, LaserBank, LaserBeamCount, LaserEntry, LaserParameters, LaserPattern, ScanOffset, ScanSize } from '#src/shared/model/lasers-command.ts';
import { FlownEntry, FlownParameters, RailEntry, RailParameters } from '#src/shared/model/trusses-command.ts';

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
 * `EPerihelionLaserPattern` by the names Remote Control reads and writes.
 */
const WireLaserPattern = Schema.Literals(['Line', 'Circle']).transform(LaserPattern.literals);

/**
 * `EPerihelionLaserBank` by the names Remote Control reads and writes.
 */
const WireLaserBank = Schema.Literals(['Low', 'Wing', 'Upper', 'Gaps']).transform(LaserBank.literals);

/**
 * `FPerihelionFramingBlade`, one framing blade.
 */
const WireFramingBlade = FramingBlade.mapFields(
  Struct.evolve({
    angle: Function.constant(deskOptional('Angle', BladeAngle)),
    insertion: Function.constant(deskOptional('Insertion', Level)),
  }),
).pipe(
  Schema.encodeKeys({
    angle: 'Angle',
    insertion: 'Insertion',
  }),
);

/**
 * `FPerihelionFixtureParameters`, a moving head's channels: each a `TOptional` but the framing blades, a plain list
 * the stage reads as empty where it is left out.
 */
const WireFixtureParameters = FixtureParameters.mapFields(
  Struct.evolve({
    animationWheel: Function.constant(deskOptional('AnimationWheel', Level)),
    animationWheelSpeed: Function.constant(deskOptional('AnimationWheelSpeed', AnimationRotationSpeed)),
    color: Function.constant(deskOptional('Color', WireColour)),
    colorWheel: Function.constant(deskOptional('ColorWheel', ColourWheelSlot)),
    cto: Function.constant(deskOptional('Cto', Level)),
    cyan: Function.constant(deskOptional('Cyan', Level)),
    dimmer: Function.constant(deskOptional('Dimmer', Level)),
    focusDistance: Function.constant(deskOptional('FocusDistance', FocusDistance)),
    framing: Function.constant(Schema.optionalKey(Schema.Array(WireFramingBlade).check(Schema.isMaxLength(FRAMING_BLADE_COUNT)))),
    framingRotation: Function.constant(deskOptional('FramingRotation', FramingRotation)),
    heavyFrost: Function.constant(deskOptional('HeavyFrost', Level)),
    iris: Function.constant(deskOptional('Iris', Level)),
    lightFrost: Function.constant(deskOptional('LightFrost', Level)),
    magenta: Function.constant(deskOptional('Magenta', Level)),
    moveSpeed: Function.constant(deskOptional('MoveSpeed', Level)),
    pan: Function.constant(deskOptional('Pan', PanDegrees)),
    prism: Function.constant(deskOptional('Prism', WirePrism)),
    prismAngle: Function.constant(deskOptional('PrismAngle', Degrees)),
    prismSpeed: Function.constant(deskOptional('PrismSpeed', PrismRotationSpeed)),
    rotatingGobo: Function.constant(deskOptional('RotatingGobo', RotatingGoboSlot)),
    rotatingGoboAngle: Function.constant(deskOptional('RotatingGoboAngle', Degrees)),
    rotatingGoboSpeed: Function.constant(deskOptional('RotatingGoboSpeed', GoboRotationSpeed)),
    shutter: Function.constant(deskOptional('Shutter', Level)),
    shutterMode: Function.constant(deskOptional('ShutterMode', WireShutterMode)),
    staticGobo: Function.constant(deskOptional('StaticGobo', StaticGoboSlot)),
    staticGoboSpeed: Function.constant(deskOptional('StaticGoboSpeed', GoboWheelSpeed)),
    strobeRate: Function.constant(deskOptional('StrobeRate', StrobeRate)),
    tilt: Function.constant(deskOptional('Tilt', TiltDegrees)),
    yellow: Function.constant(deskOptional('Yellow', Level)),
    zoom: Function.constant(deskOptional('Zoom', BeamDegrees)),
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
      }),
    ),
  ),
}).pipe(
  Schema.encodeKeys({
    fixtures: 'Fixtures',
  }),
);

/**
 * `FPerihelionTrussParameters` of a Flown batten, where it hangs.
 */
const WireFlownParameters = FlownParameters.mapFields(
  Struct.evolve({
    height: Function.constant(deskOptional('Height', TrussHeight)),
    tilt: Function.constant(deskOptional('Tilt', TrussTiltDegrees)),
    travel: Function.constant(deskOptional('Travel', Level)),
  }),
).pipe(
  Schema.encodeKeys({
    height: 'Height',
    tilt: 'Tilt',
    travel: 'Travel',
  }),
);

/**
 * `FPerihelionTrussParameters` of a Rail, where it hangs: the stage refuses a Rail's travel, so it is never written
 * (and an echo's empty `Travel` is passed over).
 */
const WireRailParameters = RailParameters.mapFields(
  Struct.evolve({
    height: Function.constant(deskOptional('Height', TrussHeight)),
    tilt: Function.constant(deskOptional('Tilt', TrussTiltDegrees)),
  }),
).pipe(
  Schema.encodeKeys({
    height: 'Height',
    tilt: 'Tilt',
  }),
);

/**
 * `FPerihelionTrusses`, the command of `SetTrusses`, whose entries (`FPerihelionTruss`) carry a plain index.
 */
export const WireTrusses = Schema.Struct({
  flown: Schema.Array(
    FlownEntry.mapFields(
      Struct.evolve({
        parameters: Function.constant(WireFlownParameters),
      }),
    ).pipe(
      Schema.encodeKeys({
        index: 'Index',
        parameters: 'Parameters',
      }),
    ),
  ),
  rails: Schema.Array(
    RailEntry.mapFields(
      Struct.evolve({
        parameters: Function.constant(WireRailParameters),
      }),
    ).pipe(
      Schema.encodeKeys({
        index: 'Index',
        parameters: 'Parameters',
      }),
    ),
  ),
}).pipe(
  Schema.encodeKeys({
    flown: 'Flown',
    rails: 'Rails',
  }),
);

/**
 * `FPerihelionLaserParameters`, a laser projector's look.
 */
const WireLaserParameters = LaserParameters.mapFields(
  Struct.evolve({
    beams: Function.constant(deskOptional('Beams', LaserBeamCount)),
    color: Function.constant(deskOptional('Color', WireColour)),
    fill: Function.constant(deskOptional('Fill', Level)),
    height: Function.constant(deskOptional('Height', ScanSize)),
    level: Function.constant(deskOptional('Level', Level)),
    pan: Function.constant(deskOptional('Pan', ScanOffset)),
    pattern: Function.constant(deskOptional('Pattern', WireLaserPattern)),
    phase: Function.constant(deskOptional('Phase', Degrees)),
    roll: Function.constant(deskOptional('Roll', Degrees)),
    tilt: Function.constant(deskOptional('Tilt', ScanOffset)),
    width: Function.constant(deskOptional('Width', ScanSize)),
  }),
).pipe(
  Schema.encodeKeys({
    beams: 'Beams',
    color: 'Color',
    fill: 'Fill',
    height: 'Height',
    level: 'Level',
    pan: 'Pan',
    pattern: 'Pattern',
    phase: 'Phase',
    roll: 'Roll',
    tilt: 'Tilt',
    width: 'Width',
  }),
);

/**
 * `FPerihelionLasers`, the command of `SetLasers`, whose entries (`FPerihelionLaser`) carry a plain index, written
 * only where it names the projector, beside the optional bank and gap. Each entry keeps the domain's check of how it
 * names its projectors, which reads the same type on both sides.
 */
export const WireLasers = Schema.Struct({
  lasers: Schema.Array(
    LaserEntry.mapFields(
      Struct.evolve({
        bank: Function.constant(deskOptional('Bank', WireLaserBank)),
        gap: Function.constant(deskOptional('Gap', GapColumn)),
        parameters: Function.constant(WireLaserParameters),
      }),
      {
        unsafePreserveChecks: true,
      },
    ).pipe(
      Schema.encodeKeys({
        bank: 'Bank',
        gap: 'Gap',
        index: 'Index',
        parameters: 'Parameters',
      }),
    ),
  ),
}).pipe(
  Schema.encodeKeys({
    lasers: 'Lasers',
  }),
);
