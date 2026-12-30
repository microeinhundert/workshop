import { Function, Schema, Struct } from 'effect';

import { WireColour } from '#src/shared/api/colour-wire.ts';
import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { Level } from '#src/shared/model/desk-measures.ts';
import { LineMetres, PatternMetres, PixelLineEntry, PixelLineIndex, PixelLineParameters, PixelLineSource, RunnerSpacing, RunnerSpeed } from '#src/shared/model/pixel-lines-command.ts';

/**
 * `EPerihelionPixelLineSource` by the names Remote Control reads and writes.
 */
const WirePixelLineSource = Schema.Literals(['Plain', 'Wave', 'Runner', 'Screens']).transform(PixelLineSource.literals);

/**
 * `FPerihelionPixelLineParameters`, what to program on a stretch of a pixel line, each field a `TOptional`.
 */
const WirePixelLineParameters = PixelLineParameters.mapFields(
  Struct.evolve({
    color: Function.constant(deskOptional('Color', WireColour)),
    length: Function.constant(deskOptional('Length', PatternMetres)),
    level: Function.constant(deskOptional('Level', Level)),
    secondColor: Function.constant(deskOptional('SecondColor', WireColour)),
    source: Function.constant(deskOptional('Source', WirePixelLineSource)),
    spacing: Function.constant(deskOptional('Spacing', RunnerSpacing)),
    speed: Function.constant(deskOptional('Speed', RunnerSpeed)),
    tail: Function.constant(deskOptional('Tail', Level)),
  }),
).pipe(
  Schema.encodeKeys({
    color: 'Color',
    length: 'Length',
    level: 'Level',
    secondColor: 'SecondColor',
    source: 'Source',
    spacing: 'Spacing',
    speed: 'Speed',
    tail: 'Tail',
  }),
);

/**
 * `FPerihelionPixelLines`, the command of `SetPixelLines`, whose entries
 * (`FPerihelionPixelLine`) name their stretch by three `TOptional` fields. Each entry
 * keeps the domain's check of its stretch, which reads the same type on both sides.
 */
export const WirePixelLines = Schema.Struct({
  lines: Schema.Array(
    PixelLineEntry.mapFields(
      Struct.evolve({
        from: Function.constant(deskOptional('From', LineMetres)),
        line: Function.constant(deskOptional('Line', PixelLineIndex)),
        parameters: Function.constant(WirePixelLineParameters),
        to: Function.constant(deskOptional('To', LineMetres)),
      }),
      {
        unsafePreserveChecks: true,
      },
    ).pipe(
      Schema.encodeKeys({
        from: 'From',
        line: 'Line',
        parameters: 'Parameters',
        to: 'To',
      }),
    ),
  ),
}).pipe(
  Schema.encodeKeys({
    lines: 'Lines',
  }),
);
