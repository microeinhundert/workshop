// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { between } from '#src/shared/model/measure-range.ts';
import { ScreenCrossingKind, ScreenCrossingStart } from '#src/shared/model/screen-words.ts';

/**
 * How long a crossing takes, beats, 0 to 64.
 */
export const CrossingBeats = Schema.Finite.check(between(0, 64)).pipe(Schema.brand('CrossingBeats'));

/**
 * How the picture of a use comes in over what its panels showed before.
 */
export const ScreenCrossing = Schema.Struct({
  beats: CrossingBeats.annotate({
    default: CrossingBeats.make(4),
    description: 'How long it takes, beats. A `Cut` takes no time, whatever this says.',
  }).pipe(Schema.optionalKey),
  kind: ScreenCrossingKind.annotate({
    default: 'cut',
    description: 'How the picture comes in.',
  }).pipe(Schema.optionalKey),
  start: ScreenCrossingStart.annotate({
    default: 'now',
    description: 'When it begins, on the show’s clock.',
  }).pipe(Schema.optionalKey),
});

/**
 * How the picture of a use comes in.
 */
export type ScreenCrossing = typeof ScreenCrossing.Type;
