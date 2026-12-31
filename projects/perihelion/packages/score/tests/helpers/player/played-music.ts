import { Array, Function, Match, Number, Option, Predicate, String } from 'effect';

import { trackSecondsAt } from '#src/shared/model/grid.ts';
import type { Music } from '#src/shared/model/music.ts';
import { between, type Stepped } from '#tests/helpers/player/played-channel.ts';
import type { PlayedClip } from '#tests/helpers/player/played-documents.ts';

/**
 * How far an Onset may lie from a border and still count as on it, seconds.
 */
const ONSET_TOLERANCE = 0.01;

/**
 * `onset-beat`: the beat a second of the sound falls on.
 */
const beatAt = ({ grid }: Music, seconds: number) => {
  const { anchors, tempo } = grid;

  const next = Array.findFirstIndex(anchors, (anchor) => {
    return anchor.seconds > seconds;
  });

  const index = Option.match(next, {
    onNone: Function.constant(anchors.length - 1),
    onSome: (after) => {
      return Number.max(0, after - 1);
    },
  });

  const start = Option.getOrThrow(Array.get(anchors, index));

  const beatsPerSecond = Option.match(Array.get(anchors, index + 1), {
    onNone: Function.constant(tempo / 60),
    onSome: (end) => {
      return (end.beat - start.beat) / (end.seconds - start.seconds);
    },
  });

  return start.beat + (seconds - start.seconds) * beatsPerSecond;
};

/**
 * The Onsets of a kind, by the name the file gives it.
 */
const onsetsOf = ({ onsets }: Music, name: string) => {
  return Array.filter(onsets, ({ kind }) => {
    return kind === String.toLowerCase(name);
  });
};

/**
 * What strikes a Clip: the Onsets of a kind, and how long the light of each rings.
 */
interface Striking {
  readonly Onset: string;
  readonly RingBeats: number;
}

/**
 * `strike` and `strike-without-onset`: the share of its light a Clip shows, by what strikes it.
 */
const strikeAt = (music: Music, { LengthBeats, StartBeat }: PlayedClip, { Onset, RingBeats }: Striking) => {
  const onsets = onsetsOf(music, Onset);
  const start = trackSecondsAt(music.grid, StartBeat) - ONSET_TOLERANCE;
  const end = trackSecondsAt(music.grid, StartBeat + LengthBeats) - ONSET_TOLERANCE;

  const isStruck = Array.some(onsets, ({ seconds }) => {
    return seconds >= start && seconds < end;
  });

  return (beat: number) => {
    if (!isStruck) {
      return 1;
    }

    return Array.reduce(onsets, 0, (highest, { seconds, strength }) => {
      const since = beat - beatAt(music, seconds);

      if (since < 0 || since >= RingBeats) {
        return highest;
      }

      return Number.max(highest, strength * (1 - since / RingBeats));
    });
  };
};

/**
 * `energy`: the energy of the music at a beat.
 */
const energyAt = ({ energy, grid, lengthSeconds }: Music, beat: number) => {
  const along = Number.clamp((trackSecondsAt(grid, beat) / lengthSeconds) * (energy.length - 1), {
    maximum: energy.length - 1,
    minimum: 0,
  });

  const lower = Number.min(Math.floor(along), energy.length - 2);

  return between(Option.getOrThrow(Array.get(energy, lower)), Option.getOrThrow(Array.get(energy, lower + 1)), along - lower);
};

/**
 * The share of its light a Clip shows at a beat.
 */
export const gainAt = (music: Music, clip: PlayedClip, beat: number) => {
  if (Predicate.isUndefined(clip.Reaction)) {
    return 1;
  }

  return Match.value(clip.Reaction).pipe(
    Match.discriminatorsExhaustive('Kind')({
      Energy: ({ LoudLevel, QuietLevel }) => {
        return between(QuietLevel, LoudLevel, energyAt(music, beat));
      },
      Step: Function.constant(1),
      Strike: (striking) => {
        return strikeAt(music, clip, striking)(beat);
      },
    }),
  );
};

/**
 * `step`: how many Onsets have stepped a Clip on since its clock began, where Onsets step it.
 */
export const stepsAt = (music: Music, { OffsetBeats = 0, Reaction, StartBeat }: PlayedClip, beat: number): Stepped => {
  if (Reaction?.Kind !== 'Step') {
    return Option.none();
  }

  const start = trackSecondsAt(music.grid, StartBeat - OffsetBeats) + ONSET_TOLERANCE;
  const now = trackSecondsAt(music.grid, beat);

  const passed = Array.filter(onsetsOf(music, Reaction.Onset), ({ seconds }) => {
    return seconds > start && seconds <= now;
  });

  return Option.some(passed.length);
};
