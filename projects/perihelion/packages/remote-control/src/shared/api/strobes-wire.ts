import { Function, Schema, Struct } from 'effect';

import { WireColour } from '#src/shared/api/colour-wire.ts';
import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { Level } from '#src/shared/model/desk-measures.ts';
import { ChaseSpread, FlashRate, FlashSeconds, SparkleDensity, StrobeColumn, StrobeEntry, StrobeIndex, StrobeMode, StrobeParameters, StrobeRow, StrobeSegments, TailSeconds } from '#src/shared/model/strobes-command.ts';

/**
 * `EPerihelionStrobeMode` by the names Remote Control reads and writes.
 */
const WireStrobeMode = Schema.Literals(['Steady', 'Flash', 'Sparkle']).transform(StrobeMode.literals);

/**
 * `FPerihelionStrobeParameters`, what to program on a strobe, each field a `TOptional`.
 */
const WireStrobeParameters = StrobeParameters.mapFields(
  Struct.evolve({
    color: Function.constant(deskOptional('Color', WireColour)),
    density: Function.constant(deskOptional('Density', SparkleDensity)),
    flashSeconds: Function.constant(deskOptional('FlashSeconds', FlashSeconds)),
    intensity: Function.constant(deskOptional('Intensity', Level)),
    mode: Function.constant(deskOptional('Mode', WireStrobeMode)),
    plates: Function.constant(deskOptional('Plates', Level)),
    rate: Function.constant(deskOptional('Rate', FlashRate)),
    segments: Function.constant(deskOptional('Segments', StrobeSegments)),
    spreadAcross: Function.constant(deskOptional('SpreadAcross', ChaseSpread)),
    spreadAlong: Function.constant(deskOptional('SpreadAlong', ChaseSpread)),
    tailSeconds: Function.constant(deskOptional('TailSeconds', TailSeconds)),
  }),
).pipe(
  Schema.encodeKeys({
    color: 'Color',
    density: 'Density',
    flashSeconds: 'FlashSeconds',
    intensity: 'Intensity',
    mode: 'Mode',
    plates: 'Plates',
    rate: 'Rate',
    segments: 'Segments',
    spreadAcross: 'SpreadAcross',
    spreadAlong: 'SpreadAlong',
    tailSeconds: 'TailSeconds',
  }),
);

/**
 * `FPerihelionStrobes`, the command of `SetStrobes`, whose entries (`FPerihelionStrobe`)
 * name their strobes by three `TOptional` fields. Each entry keeps the domain's check of
 * how it names its strobes, which reads the same type on both sides.
 */
export const WireStrobes = Schema.Struct({
  strobes: Schema.Array(
    StrobeEntry.mapFields(
      Struct.evolve({
        column: Function.constant(deskOptional('Column', StrobeColumn)),
        index: Function.constant(deskOptional('Index', StrobeIndex)),
        parameters: Function.constant(WireStrobeParameters),
        row: Function.constant(deskOptional('Row', StrobeRow)),
      }),
      {
        unsafePreserveChecks: true,
      },
    ).pipe(
      Schema.encodeKeys({
        column: 'Column',
        index: 'Index',
        parameters: 'Parameters',
        row: 'Row',
      }),
    ),
  ),
}).pipe(
  Schema.encodeKeys({
    strobes: 'Strobes',
  }),
);
