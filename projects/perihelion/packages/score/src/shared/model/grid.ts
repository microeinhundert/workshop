import { BEATS_PER_BAR, between, FASTEST_TEMPO, LONGEST_SCORE, MOST_BEATS } from '@microeinhundert/perihelion-remote-control';
import { Array, Function, Number, Option, Schema } from 'effect';

import { refusalsOf, refusedBy, refusedUnless } from '#src/shared/model/refusal.ts';
import { SHORTEST_CLIP, ShowBeat, SLOWEST_TEMPO } from '#src/shared/model/show-time.ts';

/**
 * A tempo of a Grid, beats a minute.
 */
export const GridTempo = Schema.Finite.check(between(SLOWEST_TEMPO, FASTEST_TEMPO)).pipe(Schema.brand('GridTempo'));

/**
 * A tempo of a Grid, beats a minute.
 */
export type GridTempo = typeof GridTempo.Type;

/**
 * How far before its sound a Show may start, seconds: a bar at the slowest tempo.
 */
const LONGEST_LEAD = (BEATS_PER_BAR * 60) / SLOWEST_TEMPO;

/**
 * When a beat falls in the sound of a Track, seconds from its start; under 0 before it.
 */
export const AnchorSeconds = Schema.Finite.check(between(-LONGEST_LEAD, LONGEST_SCORE)).pipe(Schema.brand('AnchorSeconds'));

/**
 * A beat whose time in the sound is known.
 */
export const Anchor = Schema.Struct({
  beat: ShowBeat.annotate({
    description: 'The beat, counted from the Show’s start. The first anchor is beat 0.',
  }),
  seconds: AnchorSeconds.annotate({
    description: 'When it falls, seconds from the start of the sound. Beat 0 falls there or before it, by less than four beats, so that it is the first of a bar.',
  }),
}).pipe(
  Schema.encodeKeys({
    beat: 'Beat',
    seconds: 'Seconds',
  }),
);

/**
 * A beat whose time in the sound is known.
 */
export type Anchor = typeof Anchor.Type;

/**
 * The anchors that do not come one after another from beat 0.
 * Those on one beat, or as good as, have no tempo between them.
 */
const orderRefusals = (anchors: readonly Anchor[]) => {
  return refusalsOf(anchors, ({ beat }, index) => {
    const path = ['anchors', index, 'beat'];
    const before = Array.get(anchors, index - 1);

    if (Option.isNone(before)) {
      return refusedUnless(
        beat === 0,
        refusedBy('anchors-in-order', {
          issue: 'the first anchor is beat 0, where the Show starts',
          path,
        }),
      );
    }

    return refusedUnless(
      beat - before.value.beat >= SHORTEST_CLIP,
      refusedBy('anchors-in-order', {
        issue: `an anchor is ${SHORTEST_CLIP} beats or more after the one before it, which is at beat ${before.value.beat}`,
        path,
      }),
    );
  });
};

/**
 * How far a tempo between two anchors may be out of the limits: at a limit itself, the seconds
 * of the anchors (0.4 and 0.6 for one beat at 300) give a little more or less than it in doubles.
 */
const TEMPO_ROUNDING = 1e-6;

/**
 * Whether music may go at a tempo between two anchors.
 */
const isPlayed = Number.between({
  maximum: FASTEST_TEMPO + TEMPO_ROUNDING,
  minimum: SLOWEST_TEMPO - TEMPO_ROUNDING,
});

/**
 * The anchors that the tempo from the one before them would be out of the limits to.
 */
const tempoRefusals = (anchors: readonly Anchor[]) => {
  return refusalsOf(anchors, ({ beat, seconds }, index) => {
    return Option.flatMap(Array.get(anchors, index - 1), (before) => {
      const lasting = seconds - before.seconds;
      const tempo = ((beat - before.beat) * 60) / lasting;

      return refusedUnless(
        lasting > 0 && isPlayed(tempo),
        refusedBy('grid-tempo', {
          issue: `from the anchor before it the music would go at ${tempo} beats a minute, and goes at ${SLOWEST_TEMPO} to ${FASTEST_TEMPO}`,
          path: ['anchors', index, 'seconds'],
        }),
      );
    });
  });
};

/**
 * Where every beat of a Track falls in its sound, without the checks across its fields.
 */
const GridFields = Schema.Struct({
  anchors: Schema.Array(Anchor).check(Schema.isMinLength(1), Schema.isMaxLength(MOST_BEATS)).annotate({
    description: 'The beats whose time is known, in their order. Between two of them the time goes in proportion.',
  }),
  tempo: GridTempo.annotate({
    description: 'The tempo after the last anchor, beats a minute. A steady Track needs one anchor and its tempo.',
  }),
});

/**
 * Where every beat of a Track falls in its sound, whether or not it has been checked.
 */
interface Beating {
  readonly anchors: readonly Anchor[];
  readonly tempo: number;
}

/**
 * When a beat falls, seconds from the start of the sound (`grid`): in proportion between the anchors on both
 * sides of it, and at the tempo after the last. The stretch after an anchor starts with the anchor's own beat.
 */
export const trackSecondsAt = ({ anchors, tempo }: Beating, beat: number) => {
  const passed = Array.takeWhile(anchors, (anchor) => {
    return anchor.beat <= beat;
  });

  const place = Array.isReadonlyArrayNonEmpty(passed) ? passed.length - 1 : 0;

  const start = Option.getOrElse(
    Array.get(anchors, place),
    Function.constant({
      beat: 0,
      seconds: 0,
    }),
  );

  const secondsPerBeat = Option.match(Array.get(anchors, place + 1), {
    onNone: Function.constant(60 / tempo),
    onSome: (end) => {
      return (end.seconds - start.seconds) / (end.beat - start.beat);
    },
  });

  return start.seconds + (beat - start.beat) * secondsPerBeat;
};

/**
 * Whether the sound starts in the first bar of the Show, or why not.
 */
const startRefusal = (grid: Beating) => {
  const start = trackSecondsAt(grid, 0);

  if (start <= 0 && trackSecondsAt(grid, BEATS_PER_BAR) > 0) {
    return true;
  }

  return refusedBy('sound-start', {
    issue: `the sound starts within the first ${BEATS_PER_BAR} beats of the Show, and beat 0 falls ${start} seconds into it`,
    path: ['anchors', 0, 'seconds'],
  });
};

/**
 * Where every beat of a Track falls. Beat 0 is always the first of a bar, so the sound of a Track
 * that begins with an upbeat starts a little into the Show, and nothing of it is cut off.
 */
export const Grid = GridFields.check(
  // Each of the first two ends the checks where it refuses: a tempo is known only
  // between anchors in their order, and the first bar only from tempos within the limits.
  Schema.makeFilter(
    ({ anchors }) => {
      return orderRefusals(anchors);
    },
    undefined,
    true,
  ),
  Schema.makeFilter(
    ({ anchors }) => {
      return tempoRefusals(anchors);
    },
    undefined,
    true,
  ),
  Schema.makeFilter(startRefusal),
).pipe(
  Schema.encodeKeys({
    anchors: 'Anchors',
    tempo: 'Tempo',
  }),
);

/**
 * Where every beat of a Track falls.
 */
export type Grid = typeof Grid.Type;
