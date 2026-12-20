import { Function, Schema, Struct } from 'effect';

import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { WireColour, WireLaserCue } from '#src/shared/api/stage-wire.ts';
import { BeamDegrees, Degrees, Level, PanDegrees, TiltDegrees, TrussHeight, TrussTiltDegrees } from '#src/shared/model/desk-measures.ts';
import { FixtureEntry, FixtureGroup, FixtureId, FixtureIndex, FixtureParameters } from '#src/shared/model/fixtures-command.ts';
import { LaserEntry, LaserParameters, LaserPattern } from '#src/shared/model/lasers-command.ts';
import { FlownEntry, RailEntry, TrussParameters } from '#src/shared/model/trusses-command.ts';

/**
 * `EPerihelionFixtureGroup` by the names Remote Control reads and writes.
 */
const WireFixtureGroup = Schema.Literals(['Apron', 'RearTruss', 'Rails', 'Ladders', 'BackRow', 'FlownFront', 'FlownSecond', 'FlownThird', 'FlownRear']).transform(FixtureGroup.literals);

/**
 * `EPerihelionLaserPattern` by the names Remote Control reads and writes.
 */
const WireLaserPattern = Schema.Literals(['Sway', 'Comb', 'Tunnel', 'Ladder']).transform(LaserPattern.literals);

/**
 * `FPerihelionFixtureParameters`, a moving head's channels.
 */
const WireFixtureParameters = FixtureParameters.mapFields(
  Struct.evolve({
    color: Function.constant(deskOptional('Color', WireColour)),
    dimmer: Function.constant(deskOptional('Dimmer', Level)),
    pan: Function.constant(deskOptional('Pan', PanDegrees)),
    shutter: Function.constant(deskOptional('Shutter', Level)),
    tilt: Function.constant(deskOptional('Tilt', TiltDegrees)),
    zoom: Function.constant(deskOptional('Zoom', BeamDegrees)),
  }),
).pipe(
  Schema.encodeKeys({
    color: 'Color',
    dimmer: 'Dimmer',
    pan: 'Pan',
    shutter: 'Shutter',
    tilt: 'Tilt',
    zoom: 'Zoom',
  }),
);

/**
 * `FPerihelionFixtures`, the command of `SetFixtures`, whose entries (`FPerihelionFixture`) name their Fixtures by
 * optional fields.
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
 * `FPerihelionTrussParameters`, where a truss hangs.
 */
const WireTrussParameters = TrussParameters.mapFields(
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
 * `FPerihelionTrusses`, the command of `SetTrusses`, whose entries (`FPerihelionTruss`) carry a plain index.
 */
export const WireTrusses = Schema.Struct({
  flown: Schema.Array(
    FlownEntry.mapFields(
      Struct.evolve({
        parameters: Function.constant(WireTrussParameters),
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
        parameters: Function.constant(WireTrussParameters),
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
    color: Function.constant(deskOptional('Color', WireColour)),
    cue: Function.constant(deskOptional('Cue', WireLaserCue)),
    cueLevel: Function.constant(deskOptional('CueLevel', Level)),
    cuePhase: Function.constant(deskOptional('CuePhase', Degrees)),
    isCued: Function.constant(deskOptional('bIsCued', Schema.Boolean)),
    level: Function.constant(deskOptional('Level', Level)),
    pattern: Function.constant(deskOptional('Pattern', WireLaserPattern)),
    phase: Function.constant(deskOptional('Phase', Degrees)),
  }),
).pipe(
  Schema.encodeKeys({
    color: 'Color',
    cue: 'Cue',
    cueLevel: 'CueLevel',
    cuePhase: 'CuePhase',
    isCued: 'bIsCued',
    level: 'Level',
    pattern: 'Pattern',
    phase: 'Phase',
  }),
);

/**
 * `FPerihelionLasers`, the command of `SetLasers`, whose entries (`FPerihelionLaser`) carry a plain index.
 */
export const WireLasers = Schema.Struct({
  lasers: Schema.Array(
    LaserEntry.mapFields(
      Struct.evolve({
        parameters: Function.constant(WireLaserParameters),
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
    lasers: 'Lasers',
  }),
);
