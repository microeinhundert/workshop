import { Array, Function, Number, Option, Result } from 'effect';

import { type HeadValues, lights, type Played } from '#tests/helpers/player/played-clip.ts';
import type { Head } from '#tests/helpers/player/played-entries.ts';
import { followingClips, laneOver, type Shown } from '#tests/helpers/player/played-lane.ts';

/**
 * `rest`: a head that no Clip lights, as far as the moments look.
 */
const REST: HeadValues = {
  Cyan: 0,
  Dimmer: 0,
  Magenta: 0,
  Pan: 0,
  Shutter: 1,
  StaticGobo: 0,
  Tilt: 0,
  Yellow: 0,
  Zoom: 6,
};

/**
 * From when to when a Clip lights a head, its fade past its end included.
 */
interface Lit {
  readonly end: number;
  readonly start: number;
}

/**
 * The spans in which the Clips of a Score light a head. One that plays on past
 * its end counts until the fade in of the Clip after it is over (`mark`).
 */
const litSpans = (played: Played, head: Head): readonly Lit[] => {
  return Array.flatMap(played.score.Lanes, (lane) => {
    const clips = followingClips(lane);

    return Array.filterMap(clips, (following, index) => {
      if (!lights(played, following, head)) {
        return Result.failVoid;
      }

      const next = Option.filter(Array.get(clips, index + 1), ({ before }) => {
        return Option.isSome(before);
      });

      return Result.succeed({
        end: Option.match(next, {
          onNone: Function.constant(following.end),
          onSome: ({ clip }) => {
            return clip.StartBeat + clip.FadeInBeats;
          },
        }),
        start: following.clip.StartBeat,
      });
    });
  });
};

/**
 * `mark`: the beat whose place a head that no Clip lights waits in, if a later Clip lights it.
 */
const markOf = (spans: readonly Lit[], beat: number) => {
  const isPlaying = Array.some(spans, ({ end, start }) => {
    return start <= beat && beat < end;
  });

  if (isPlaying) {
    return Option.none();
  }

  const starts = Array.filterMap(spans, ({ start }) => {
    return Result.liftPredicate(start, Number.isGreaterThan(beat), Function.constVoid);
  });

  return Array.head(Array.sort(starts, Number.Order));
};

/**
 * What the Stage shows on a head at a beat (`order`), as the specification
 * says it. It is written of the specification alone.
 */
export const headAt = (played: Played, head: Head): Shown => {
  const resting: Shown = Function.constant(REST);

  const shownAt = Array.reduce(played.score.Lanes, resting, (below, lane) => {
    return laneOver(lane, {
      below,
      head,
      played,
    });
  });

  const spans = litSpans(played, head);

  return (beat) => {
    const shown = shownAt(beat);

    return Option.match(markOf(spans, beat), {
      onNone: Function.constant(shown),
      onSome: (mark) => {
        const { Pan = 0, Tilt = 0 } = shownAt(mark);

        return {
          ...shown,
          Pan,
          Tilt,
        };
      },
    });
  };
};
