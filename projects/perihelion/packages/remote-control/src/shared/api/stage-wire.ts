import { Function, Schema, SchemaTransformation, Struct } from 'effect';

import { Fixture } from '#src/shared/model/fixture-frame.ts';
import { LaserAperture } from '#src/shared/model/laser-frame.ts';
import { LightColour } from '#src/shared/model/light-colour.ts';
import { OriginalVector } from '#src/shared/model/original-vector.ts';
import { ShowParameters } from '#src/shared/model/show-parameters.ts';
import { StageControl } from '#src/shared/model/stage-control.ts';
import { StageState } from '#src/shared/model/stage-state.ts';
import { StageTransport } from '#src/shared/model/stage-transport.ts';
import { ViewCommand } from '#src/shared/model/view-command.ts';

/**
 * An `FVector` as Remote Control writes it, in the original's metres and axes, which the stage turns into its own.
 */
const WireVector = OriginalVector.pipe(
  Schema.encodeKeys({
    alongX: 'X',
    alongY: 'Y',
    alongZ: 'Z',
  }),
);

/**
 * An `FLinearColor` as Remote Control writes it, opaque: a light's colour has no alpha of its own.
 */
const WireColour = Schema.Struct({
  alpha: Schema.Finite,
  blue: Schema.Finite,
  green: Schema.Finite,
  red: Schema.Finite,
}).pipe(
  Schema.encodeKeys({
    alpha: 'A',
    blue: 'B',
    green: 'G',
    red: 'R',
  }),
  Schema.decodeTo(
    LightColour,
    SchemaTransformation.transform({
      decode: (wire) => {
        return {
          blue: wire.blue,
          green: wire.green,
          red: wire.red,
        };
      },
      encode: (colour) => {
        return {
          ...colour,
          alpha: 1,
        };
      },
    }),
  ),
);

/**
 * `EPerihelionView` by the names Remote Control and the stage's command line read and write (each enumerator's display
 * name is its name), decoded to the View it names.
 */
export const UnrealView = Schema.Literals(['Floor', 'InCrowd', 'Crane', 'Booth', 'Solo', 'Stage', 'Hall', 'FrontRow']).transform(['floor', 'in-crowd', 'crane', 'booth', 'solo', 'stage', 'hall', 'front-row']);

/**
 * `EPerihelionControlSource` by the names Remote Control reads and writes.
 */
const WireControlSource = Schema.Literals(['Score', 'Remote']).transform(['score', 'remote']);

/**
 * `FPerihelionTransport`, the parameter of `SetTransport`.
 */
export const WireTransport = StageTransport.pipe(
  Schema.encodeKeys({
    isPlaying: 'bIsPlaying',
    rate: 'Rate',
    seconds: 'Seconds',
  }),
);

/**
 * `FPerihelionControl`, the parameter of `SetControl`.
 */
export const WireControl = StageControl.mapFields(
  Struct.evolve({
    source: Function.constant(WireControlSource),
  }),
).pipe(
  Schema.encodeKeys({
    source: 'Source',
  }),
);

/**
 * `FPerihelionShowParameters`, the parameter of `SetShow`.
 */
export const WireShow = ShowParameters.mapFields(
  Struct.evolve({
    gel: Function.constant(WireColour),
    ice: Function.constant(WireColour),
    violet: Function.constant(WireColour),
  }),
).pipe(
  Schema.encodeKeys({
    act: 'Act',
    answer: 'Answer',
    areSparksVisible: 'bAreSparksVisible',
    areWingsVisible: 'bAreWingsVisible',
    beat: 'Beat',
    cloudMask: 'CloudMask',
    cueDim: 'CueDim',
    cueLook: 'CueLook',
    cueMix: 'CueMix',
    fire: 'Fire',
    gel: 'Gel',
    hit: 'Hit',
    ice: 'Ice',
    isIsolated: 'bIsIsolated',
    isPyroBurning: 'bIsPyroBurning',
    pyroAge: 'PyroAge',
    seconds: 'Seconds',
    violet: 'Violet',
  }),
);

/**
 * `FPerihelionFixture`, one Fixture's look in a frame.
 */
const WireFixture = Fixture.mapFields(
  Struct.evolve({
    aim: Function.constant(WireVector),
    colour: Function.constant(WireColour),
  }),
).pipe(
  Schema.encodeKeys({
    aim: 'Aim',
    colour: 'Color',
    index: 'Index',
    length: 'Length',
    power: 'Power',
    width: 'Width',
  }),
);

/**
 * `FPerihelionFixtureFrame`, the parameter of `SetFixtures`.
 */
export const WireFixtureFrame = Schema.Struct({
  fixtures: Schema.Array(WireFixture),
}).pipe(
  Schema.encodeKeys({
    fixtures: 'Fixtures',
  }),
);

/**
 * `FPerihelionLaserAperture`, one laser projector's look in a frame.
 */
const WireLaserAperture = LaserAperture.mapFields(
  Struct.evolve({
    colour: Function.constant(WireColour),
  }),
).pipe(
  Schema.encodeKeys({
    colour: 'Color',
    index: 'Index',
    level: 'Level',
  }),
);

/**
 * `FPerihelionLaserFrame`, the parameter of `SetLasers`.
 */
export const WireLaserFrame = Schema.Struct({
  apertures: Schema.Array(WireLaserAperture),
}).pipe(
  Schema.encodeKeys({
    apertures: 'Apertures',
  }),
);

/**
 * `FPerihelionViewCommand`, the parameter of `SetView`.
 */
export const WireViewCommand = ViewCommand.mapFields(
  Struct.evolve({
    view: Function.constant(UnrealView),
  }),
).pipe(
  Schema.encodeKeys({
    pitch: 'Pitch',
    view: 'View',
    yaw: 'Yaw',
    zoom: 'Zoom',
  }),
);

/**
 * `FPerihelionCueCommand`, the parameter of `Cue`, which carries nothing: the stage jumps to the next Act.
 */
export const WireCue = Schema.Struct({});

/**
 * `FPerihelionStageState`, what `GetState` answers.
 */
export const WireStageState = StageState.mapFields(
  Struct.evolve({
    controlSource: Function.constant(WireControlSource),
    view: Function.constant(UnrealView),
  }),
).pipe(
  Schema.encodeKeys({
    act: 'Act',
    beat: 'Beat',
    controlSource: 'ControlSource',
    isPlaying: 'bIsPlaying',
    rate: 'Rate',
    seconds: 'Seconds',
    view: 'View',
  }),
);
