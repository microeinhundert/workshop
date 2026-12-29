// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Array, Number, Schema } from 'effect';

import { Level } from '#src/shared/model/desk-measures.ts';
import { between } from '#src/shared/model/measure-range.ts';
import { StageColour } from '#src/shared/model/stage-colour.ts';

/**
 * How many pixel lines hang under the roof, 0 at house left to 6 at house right.
 */
export const PIXEL_LINE_COUNT = 7;

/**
 * How long each pixel line is, metres, from its end over the stage to the back of the hall: a tube a metre.
 */
export const PIXEL_LINE_METRES = 87;

/**
 * What a pixel line draws: its colour, still; a wave between its two colours; stretches of its colour that run over its
 * second colour; or the screens' picture, which runs on over the whole roof.
 */
export const PixelLineSource = Schema.Literals(['plain', 'wave', 'runner', 'screens']);

/**
 * A place along a pixel line, metres from its end over the stage, 0 to 87.
 */
export const LineMetres = Schema.Finite.check(between(0, PIXEL_LINE_METRES)).pipe(Schema.brand('LineMetres'));

/**
 * How long a runner is, or a wave from crest to crest, metres, 0.1 to 87.
 */
export const PatternMetres = Schema.Finite.check(between(0.1, PIXEL_LINE_METRES)).pipe(Schema.brand('PatternMetres'));

/**
 * How far apart the heads of two runners are, metres, 0 (one alone) to 87.
 */
export const RunnerSpacing = Schema.Finite.check(between(0, PIXEL_LINE_METRES)).pipe(Schema.brand('RunnerSpacing'));

/**
 * How fast light runs along a pixel line, metres a second, -60
 * to 60: to the back of the hall, and under 0 to the stage.
 */
export const RunnerSpeed = Schema.Finite.check(between(-60, 60)).pipe(Schema.brand('RunnerSpeed'));

/**
 * What to program on a stretch of a pixel line, each field left out
 * where it is not programmed: its colours, and what runs along it.
 */
export const PixelLineParameters = Schema.Struct({
  color: StageColour.annotate({
    description: 'Its colour, and the colour of a runner and of a wave’s crests.',
  }).pipe(Schema.optionalKey),
  length: PatternMetres.annotate({
    description: 'How long a `Runner` is, or a `Wave` from crest to crest, metres.',
  }).pipe(Schema.optionalKey),
  level: Level.annotate({
    description: 'How bright it is: 0 is dark, 1 is the pixels’ full light, which fills the hall. 0.03 reads as a clear line.',
  }).pipe(Schema.optionalKey),
  secondColor: StageColour.annotate({
    description: 'The colour of a `Wave`’s troughs and of what lies between two runners.',
  }).pipe(Schema.optionalKey),
  source: PixelLineSource.annotate({
    description: 'What it draws. Setting it starts the movement at that moment, also where it had the source already: `Runner` sent again sends another.',
  }).pipe(Schema.optionalKey),
  spacing: RunnerSpacing.annotate({
    description: 'How far behind a runner the next one follows, head to head, metres. 0 sends one alone.',
  }).pipe(Schema.optionalKey),
  speed: RunnerSpeed.annotate({
    description: 'How fast a runner or a wave travels, metres a second: from the stage to the back of the hall, and under 0 toward the stage.',
  }).pipe(Schema.optionalKey),
  tail: Level.annotate({
    description: 'The share of a runner that fades out behind its head.',
  }).pipe(Schema.optionalKey),
});

/**
 * What to program on a stretch of a pixel line.
 */
export type PixelLineParameters = typeof PixelLineParameters.Type;

/**
 * A pixel line, 0 at house left to 6 at house right.
 */
export const PixelLineIndex = Schema.Int.check(between(0, PIXEL_LINE_COUNT - 1)).pipe(Schema.brand('PixelLineIndex'));

/**
 * A pixel line, 0 to 6.
 */
export type PixelLineIndex = typeof PixelLineIndex.Type;

/**
 * Where the stretch of an entry begins and ends, metres; the line's end where it is left out.
 */
interface Stretch {
  readonly from?: number;
  readonly to?: number;
}

/**
 * Where the middles of the tubes lie along a line, metres.
 */
const TUBE_MIDDLES = Array.makeBy(PIXEL_LINE_METRES, (tube) => {
  return tube + 0.5;
});

/**
 * Whether a stretch holds the middle of a tube, or why not: the
 * stage programs whole tubes and refuses a stretch that holds none.
 */
const stretchRefusal = ({ from = 0, to = PIXEL_LINE_METRES }: Stretch) => {
  const hasTube = Array.some(
    TUBE_MIDDLES,
    Number.between({
      maximum: to,
      minimum: from,
    }),
  );

  if (hasTube) {
    return true;
  }

  return {
    issue: 'the stretch holds the middle of no tube: the tubes are a metre long, their middles at 0.5, 1.5 and on to 86.5',
    path: ['to'],
  };
};

/**
 * A stretch of a pixel line to program and with what: whole tubes, those whose middles lie between its two ends. It is
 * on one line, or on all of them where the entry names none.
 */
export const PixelLineEntry = Schema.Struct({
  from: LineMetres.annotate({
    description: 'Where the stretch begins, metres from the line’s end over the stage. Left out, it begins there.',
  }).pipe(Schema.optionalKey),
  line: PixelLineIndex.annotate({
    description: 'The line, counted from the audience’s left. Without it the entry programs every line.',
  }).pipe(Schema.optionalKey),
  parameters: PixelLineParameters.annotate({
    description: 'What to program on the stretch.',
  }),
  to: LineMetres.annotate({
    description: 'Where the stretch ends, metres from the same end. Left out, it ends at the back of the hall.',
  }).pipe(Schema.optionalKey),
}).check(Schema.makeFilter(stretchRefusal));

/**
 * A stretch of a pixel line to program and with what.
 */
export type PixelLineEntry = typeof PixelLineEntry.Type;

/**
 * What to program on some or all pixel lines under the roof (`setPixelLines`), the entries applied in order.
 */
export const PixelLinesCommand = Schema.Struct({
  lines: Schema.Array(PixelLineEntry).annotate({
    description: 'The stretches to program and with what, applied in order: a later entry wins where two name the same tube.',
  }),
});

/**
 * What to program on some or all pixel lines.
 */
export type PixelLinesCommand = typeof PixelLinesCommand.Type;
