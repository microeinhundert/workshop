import { Array, Function, MutableHashMap, Number, Option, Record, Struct } from 'effect';

import { BEAT_TOLERANCE } from '#src/shared/model/show-time.ts';
import { between } from '#tests/helpers/player/played-channel.ts';
import { clipValuesAt, type Ending, type HeadValues, lights, type Played } from '#tests/helpers/player/played-clip.ts';
import type { PlayedLane } from '#tests/helpers/player/played-documents.ts';
import type { Head } from '#tests/helpers/player/played-entries.ts';

/**
 * `light`: the channels that are the light of a head.
 */
const LIGHT = ['Dimmer', 'Shutter'];

/**
 * `steps-in-a-fade`: the channels here that do not blend.
 */
const STEPPED = ['StaticGobo'];

/**
 * What a head shows at a beat.
 */
export type Shown = (beat: number) => HeadValues;

/**
 * A Clip in its Lane: the beat it ends on, and the Clip before, if it plays on past its end while this one fades in.
 */
export interface Following extends Ending {
  readonly before: Option.Option<Ending>;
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
 * `fade-from-clip-before`: the Clips of a Lane, each with the one before that ends as it starts and has no fade out.
 */
export const followingClips = (lane: PlayedLane): readonly Following[] => {
  const clips = endingClips(lane);

  return Array.map(clips, ({ clip, end }, index) => {
    return {
      before: Option.filter(Array.get(clips, index - 1), (other) => {
        return other.end === clip.StartBeat && other.clip.FadeOutBeats === 0;
      }),
      clip,
      end,
    };
  });
};

/**
 * Whether a head has light (`light`).
 */
const isLit = ({ Dimmer = 0, Shutter = 1 }: HeadValues) => {
  return Dimmer * Shutter > 0;
};

/**
 * What a head comes from and goes to in a fade, and how far that has come.
 */
interface Fade {
  readonly from: HeadValues;
  readonly share: number;
  readonly to: HeadValues;
}

/**
 * `fade`, `steps-in-a-fade`: a head on its way from some values to others.
 */
const blended = ({ from, share, to }: Fade): HeadValues => {
  return Record.map(to, (value, name) => {
    if (Array.contains(STEPPED, name)) {
      return value;
    }

    return between(from[name] ?? 0, value, share);
  });
};

/**
 * `dark-below`, `light-left-behind`: a head of which the light alone is on its way, and all else stands at some values.
 */
const lightBlended = (fade: Fade, standing: HeadValues): HeadValues => {
  return Struct.assign(
    standing,
    Record.filter(blended(fade), (_, name) => {
      return Array.contains(LIGHT, name);
    }),
  );
};

/**
 * `fade-ramp`: how far a fade has come after a share of its beats, where it gathers pace over a share of them.
 */
const wayAt = (share: number, ramp: number): number => {
  if (share > 1 - ramp) {
    return 1 - wayAt(1 - share, ramp);
  }

  if (share < ramp) {
    const gathered = share / ramp;

    return (ramp / (1 - ramp)) * gathered ** 3 * (1 - gathered / 2);
  }

  return (share - ramp / 2) / (1 - ramp);
};

/**
 * How far a fade has come so many beats after it began. One of no beats is over at once.
 */
const passed = (since: number, beats: number, rampBeats = 0) => {
  if (since >= beats) {
    return 1;
  }

  return wayAt(since / beats, Number.min(rampBeats / beats, 1 / 2));
};

/**
 * A head of what the player plays, and what is below a Lane there.
 */
interface Under {
  readonly below: Shown;
  readonly head: Head;
  readonly played: Played;
}

/**
 * What a Clip gives a head over what is below it.
 */
const clipOver = ({ below, head, played }: Under, ending: Ending): Shown => {
  return (beat) => {
    const lower = below(beat);

    return Struct.assign(
      lower,
      clipValuesAt(played, ending, {
        beat,
        below: lower,
        head,
      }),
    );
  };
};

/**
 * `light-left-behind`: whether the Clip before leaves the head to go out as it was playing.
 */
const isLeftBehind = (under: Under, following: Following) => {
  const { before, clip } = following;
  const { head, played } = under;

  const isLitBefore = Option.exists(before, (other) => {
    return lights(played, other, head);
  });

  if (!isLitBefore || lights(played, following, head)) {
    return false;
  }

  return !isLit(clipOver(under, following)(clip.StartBeat + clip.FadeInBeats));
};

/**
 * What a Clip shows on a head while it fades in.
 */
const fadedIn = (under: Under, following: Following): Shown => {
  const { before, clip } = following;

  const from = Option.match(before, {
    onNone: Function.constant(under.below),
    onSome: (other) => {
      return clipOver(under, other);
    },
  });

  return (beat) => {
    const fade = {
      from: from(beat),
      share: passed(beat - clip.StartBeat, clip.FadeInBeats, clip.FadeRampBeats),
      to: clipOver(under, following)(beat),
    };

    if (isLeftBehind(under, following)) {
      return lightBlended(fade, fade.from);
    }

    if (isLit(from(clip.StartBeat))) {
      return blended(fade);
    }

    return lightBlended(fade, fade.to);
  };
};

/**
 * What a Clip shows on a head from the end of its fade in on.
 */
const fadedOut = (under: Under, following: Following): Shown => {
  const { clip, end } = following;

  return (beat) => {
    const fade = {
      from: under.below(beat),
      share: passed(end - beat, clip.FadeOutBeats, clip.FadeRampBeats),
      to: clipOver(under, following)(beat),
    };

    if (isLit(under.below(end))) {
      return blended(fade);
    }

    return lightBlended(fade, fade.to);
  };
};

/**
 * The same, worked out once for each beat. A Lane asks several times for what
 * is below it, so without this each Lane would multiply the work of all below.
 */
const remembered = (shown: Shown): Shown => {
  const known = MutableHashMap.empty<number, HeadValues>();

  return (beat) => {
    return Option.getOrElse(MutableHashMap.get(known, beat), () => {
      const values = shown(beat);

      MutableHashMap.set(known, beat, values);

      return values;
    });
  };
};

/**
 * What a Lane gives a head over what is below it (`clip-span`).
 */
export const laneOver = (lane: PlayedLane, under: Under): Shown => {
  const clips = followingClips(lane);

  return remembered((beat) => {
    const playing = Array.findFirst(clips, ({ clip, end }) => {
      return clip.StartBeat <= beat && beat < end;
    });

    return Option.match(playing, {
      onNone: () => {
        return under.below(beat);
      },
      onSome: (following) => {
        const { FadeInBeats, StartBeat } = following.clip;

        if (beat < StartBeat + FadeInBeats) {
          return fadedIn(under, following)(beat);
        }

        return fadedOut(under, following)(beat);
      },
    });
  });
};
