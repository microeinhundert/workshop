import { Array, Boolean, Function, Number, Option, Predicate, Record, Result, Struct } from 'effect';

import { BEAT_TOLERANCE } from '#src/shared/model/show-time.ts';
import { between } from '#tests/helpers/player/played-channel.ts';
import { clipValuesAt, type Head, type HeadValues, type Played } from '#tests/helpers/player/played-clip.ts';
import type { PlayedClip, PlayedLane } from '#tests/helpers/player/played-documents.ts';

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
 * `steps-in-a-fade`: the channels here that do not blend.
 */
const STEPPED = ['StaticGobo'];

/**
 * A Clip and the beat it ends on.
 */
interface Ending {
  readonly clip: PlayedClip;
  readonly end: number;
}

/**
 * `one-beat`: the Clips of a Lane, each ending where the next starts if the two share a beat.
 */
const endingClips = ({ Clips }: PlayedLane): readonly Ending[] => {
  return Array.map(Clips, (clip, index) => {
    const end = clip.StartBeat + clip.LengthBeats;

    const touched = Option.filter(Array.get(Clips, index + 1), ({ StartBeat }) => {
      return StartBeat - end < BEAT_TOLERANCE;
    });

    return {
      clip,
      end: Option.match(touched, {
        onNone: Function.constant(end),
        onSome: ({ StartBeat }) => {
          return StartBeat;
        },
      }),
    };
  });
};

/**
 * What a head shows at a beat.
 */
type Shown = (beat: number) => HeadValues;

/**
 * Whether a head has light.
 */
const isLit = ({ Dimmer = 0, Shutter = 1 }: HeadValues) => {
  return Dimmer * Shutter > 0;
};

/**
 * How far a fade has come, and whether the head was dark before it.
 */
interface Fade {
  readonly isDark: boolean;
  readonly share: number;
}

/**
 * `fade`: a head on its way from some values to others. A dark one only fades its light (`dark-below`).
 */
const fadedTo = (from: HeadValues, shown: HeadValues, { isDark, share }: Fade): HeadValues => {
  return Record.map(shown, (value, name) => {
    const isAtOnce = isDark && name !== 'Dimmer';

    if (isAtOnce || Array.contains(STEPPED, name)) {
      return value;
    }

    return between(from[name] ?? 0, value, share);
  });
};

/**
 * The share of a fade that has passed. One of no beats has passed at once.
 */
const passed = (since: number, beats: number) => {
  const share = Option.getOrElse(Number.divide(since, beats), Function.constant(1));

  return Number.min(share, 1);
};

/**
 * What a Clip gives over what is below it.
 */
type Over = (clip: PlayedClip) => Shown;

/**
 * `fade-from-clip-before`: what a Clip comes in over, the Clip that ends as it starts or what is below.
 */
const cameFrom = ({ StartBeat }: PlayedClip, before: Option.Option<Ending>, over: Over) => {
  const touching = Option.filter(before, ({ clip, end }) => {
    return end === StartBeat && clip.FadeOutBeats === 0;
  });

  return Option.map(touching, ({ clip }) => {
    return over(clip);
  });
};

/**
 * What a Lane gives a head over what is below it.
 */
const laneOver = (played: Played, head: Head, below: Shown): Over => {
  return (clip) => {
    return (beat) => {
      const lower = below(beat);

      return Struct.assign(
        lower,
        clipValuesAt(played, clip, {
          beat,
          below: lower,
          head,
        }),
      );
    };
  };
};

/**
 * `clip-span`: the place in its Lane of the Clip that plays at a beat.
 */
const playingIndex = (clips: readonly Ending[], beat: number) => {
  return Array.findFirstIndex(clips, ({ clip, end }) => {
    return clip.StartBeat <= beat && beat < end;
  });
};

/**
 * What a Lane gives at a beat, over what is below it.
 */
const laneAt = (lane: PlayedLane, below: Shown, over: Over): Shown => {
  const clips = endingClips(lane);

  return (beat) => {
    return Option.match(playingIndex(clips, beat), {
      onNone: () => {
        return below(beat);
      },
      onSome: (index) => {
        const { clip, end } = Option.getOrThrow(Array.get(clips, index));
        const shown = over(clip)(beat);

        if (beat >= clip.StartBeat + clip.FadeInBeats) {
          return fadedTo(below(beat), shown, {
            isDark: !isLit(below(end)),
            share: passed(end - beat, clip.FadeOutBeats),
          });
        }

        const from = Option.getOrElse(cameFrom(clip, Array.get(clips, index - 1), over), Function.constant(below));

        return fadedTo(from(beat), shown, {
          isDark: !isLit(from(clip.StartBeat)),
          share: passed(beat - clip.StartBeat, clip.FadeInBeats),
        });
      },
    });
  };
};

/**
 * The Lanes of a group, the lowest first.
 */
const lanesOf = ({ score }: Played, group: string) => {
  return Array.filter(score.Lanes, ({ Group }) => {
    return Group === group;
  });
};

/**
 * The Clips of a Lane that set the light of its heads.
 */
const lightingClips = (lane: PlayedLane) => {
  return Array.filter(endingClips(lane), ({ clip }) => {
    return Array.some(clip.Entries, ({ Parameters }) => {
      return Predicate.hasProperty(Parameters, 'Dimmer');
    });
  });
};

/**
 * `mark`: the beat whose place a head that no Clip lights waits in, if a later Clip lights it.
 */
const markOf = (played: Played, group: string, beat: number) => {
  const lighting = Array.flatMap(lanesOf(played, group), lightingClips);

  const starts = Array.filterMap(lighting, ({ clip }) => {
    return Result.liftPredicate(clip.StartBeat, Number.isGreaterThan(beat), Function.constVoid);
  });

  if (Boolean.not(Array.isReadonlyArrayNonEmpty(starts)) || Option.isSome(playingIndex(lighting, beat))) {
    return Option.none();
  }

  return Array.head(Array.sort(starts, Number.Order));
};

/**
 * What the Stage shows on a head of a group at a beat (`order`), as `SPECIFICATION.md` says it. It is written of the
 * specification alone and knows heads that an entry names by their whole group, which is what the moments show.
 */
export const headAt = (played: Played, group: string, head: Head): Shown => {
  const resting: Shown = Function.constant(REST);

  const shownAt = Array.reduce(lanesOf(played, group), resting, (below, lane) => {
    return laneAt(lane, below, laneOver(played, head, below));
  });

  return (beat) => {
    const shown = shownAt(beat);

    return Option.match(markOf(played, group, beat), {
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
