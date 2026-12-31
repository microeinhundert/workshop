import { between, Level } from '@microeinhundert/perihelion-remote-control';
import { Array, Number, Option, Schema } from 'effect';

import { formatVersion } from '#src/shared/model/format-version.ts';
import { Grid, trackSecondsAt } from '#src/shared/model/grid.ts';
import { Onset } from '#src/shared/model/onset.ts';
import { refusalsOf, refusedBy, refusedUnless } from '#src/shared/model/refusal.ts';
import { LONGEST_SHOW } from '#src/shared/model/show-time.ts';
import { TrackId } from '#src/shared/model/track-id.ts';

/**
 * The version of the format of a Track's music.
 */
export const MUSIC_VERSION = 1;

/**
 * The shortest sound of a Track, seconds.
 */
const SHORTEST_SOUND = 1;

/**
 * The most Onsets of a Track: sixteen a second for the longest Show, and some.
 */
const MOST_ONSETS = 16_384;

/**
 * The fewest values of the energy: one at the start of the sound and one at its end.
 */
const FEWEST_ENERGY_VALUES = 2;

/**
 * The most values the energy has in a second: a light that follows more of them could flicker.
 */
const ENERGY_RATE = 4;

/**
 * The Onsets of a Track that stand where none can: before the one before them, or after the sound's end.
 */
const onsetRefusals = (onsets: readonly Onset[], length: number) => {
  return refusalsOf(onsets, ({ seconds }, index) => {
    const path = ['onsets', index, 'seconds'];
    const before = Array.get(onsets, index - 1);

    if (Option.isSome(before) && seconds < before.value.seconds) {
      return Option.some(
        refusedBy('onsets-in-order', {
          issue: `the Onsets are in the order of their times, and the one before this is at ${before.value.seconds} seconds`,
          path,
        }),
      );
    }

    return refusedUnless(
      seconds <= length,
      refusedBy('onsets-in-order', {
        issue: `the sound ends at ${length} seconds`,
        path,
      }),
    );
  });
};

/**
 * The most values the energy of a sound of so many seconds has.
 */
const mostEnergyValues = (length: number) => {
  return Number.max(FEWEST_ENERGY_VALUES, length * ENERGY_RATE + 1);
};

/**
 * What the Stage knows of the sound of a Track: where its beats fall, when its sounds begin
 * and how much energy it has. It is measured from the Track once, before a Show plays it.
 * The Score that lies over it is a document of its own, so a corrected Grid keeps the Score.
 */
export const Music = Schema.Struct({
  energy: Schema.Array(Level)
    .check(Schema.isMinLength(FEWEST_ENERGY_VALUES), Schema.isMaxLength(mostEnergyValues(LONGEST_SHOW)))
    .annotate({
      description: 'How much energy the music has, evenly spaced in time: the first value is at the start of the sound, the last at its end, and between two of them it goes over in proportion. It has at most four values a second.',
    }),
  grid: Grid.annotate({
    description: 'Where every beat falls.',
  }),
  lengthSeconds: Schema.Finite.check(between(SHORTEST_SOUND, LONGEST_SHOW)).annotate({
    description: 'How long the sound is, seconds. The Show ends with it.',
  }),
  onsets: Schema.Array(Onset).check(Schema.isMaxLength(MOST_ONSETS)).annotate({
    description: 'When its sounds begin, in the order of their times.',
  }),
  track: TrackId.annotate({
    description: 'The Track it is measured from, by its ID.',
  }),
  version: formatVersion(MUSIC_VERSION),
})
  .check(
    Schema.makeFilter(({ lengthSeconds, onsets }) => {
      return onsetRefusals(onsets, lengthSeconds);
    }),
    Schema.makeFilter(({ energy, lengthSeconds }) => {
      return (
        energy.length <= mostEnergyValues(lengthSeconds) ||
        refusedBy('slow-energy', {
          issue: `the energy has ${ENERGY_RATE} values a second at most, and ${energy.length} for ${lengthSeconds} seconds`,
          path: ['energy'],
        })
      );
    }),
    Schema.makeFilter(({ grid, lengthSeconds }) => {
      const lead = -trackSecondsAt(grid, 0);

      return (
        Number.sum(lead, lengthSeconds) <= LONGEST_SHOW ||
        refusedBy('sound-length', {
          issue: `the sound ends within ${LONGEST_SHOW} seconds of the Show’s start, and starts ${lead} seconds into it`,
          path: ['lengthSeconds'],
        })
      );
    }),
  )
  .pipe(
    Schema.encodeKeys({
      energy: 'Energy',
      grid: 'Grid',
      lengthSeconds: 'LengthSeconds',
      onsets: 'Onsets',
      track: 'Track',
      version: 'Version',
    }),
  );

/**
 * What the Stage knows of the sound of a Track.
 */
export type Music = typeof Music.Type;
