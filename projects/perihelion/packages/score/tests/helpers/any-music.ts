import { BEATS_PER_BAR, Level } from '@microeinhundert/perihelion-remote-control';
import { Arbitrary, Array, Number, Order, Tuple } from 'effect';

import { AnchorSeconds, GridTempo } from '#src/shared/model/grid.ts';
import { Music, MUSIC_VERSION } from '#src/shared/model/music.ts';
import { Onset, TrackSeconds } from '#src/shared/model/onset.ts';
import { ShowBeat } from '#src/shared/model/show-time.ts';
import { anyOf, fewOf } from '#tests/helpers/any-of.ts';
import { TRACK } from '#tests/helpers/score-json.ts';

/**
 * How long the sound of every Track here is, seconds.
 */
const SOUND_LENGTH = TrackSeconds.make(600);

/**
 * How many beats lie between two anchors.
 */
const STRETCH_BEATS = 32;

/**
 * The Onsets in the order of their times.
 */
const BY_TIME = Order.mapInput(Order.Number, ({ seconds }: Onset) => {
  return seconds;
});

/**
 * An anchor after each stretch of 32 beats at a tempo. The upbeat before the first is a share of a bar.
 */
const anchorsOf = (tempos: readonly [GridTempo, ...GridTempo[]], upbeat: number) => {
  // The bounds of the tempo are taken a little closer, since the seconds of an anchor are rounded.
  const lengths = Array.map(tempos, (tempo) => {
    return (
      (STRETCH_BEATS * 60) /
      Number.clamp(tempo, {
        maximum: 299,
        minimum: 21,
      })
    );
  });

  const start = -(upbeat * BEATS_PER_BAR * Array.headNonEmpty(lengths)) / STRETCH_BEATS / 2;

  return Array.map(Array.scan(lengths, start, Number.sum), (seconds, index) => {
    return {
      beat: ShowBeat.make(index * STRETCH_BEATS),
      seconds: AnchorSeconds.make(seconds),
    };
  });
};

/**
 * Any music of a Track of ten minutes, its Onsets in their order and its anchors one after another.
 */
export const anyMusic = Arbitrary.map(
  Arbitrary.all({
    energy: fewOf(anyOf(Level)),
    first: anyOf(GridTempo),
    onsets: fewOf(anyOf(Onset)),
    second: anyOf(GridTempo),
    tempo: anyOf(GridTempo),
    upbeat: anyOf(Level),
  }),
  ({ energy, first, onsets, second, tempo, upbeat }) => {
    const heard = Array.map(onsets, (onset) => {
      return {
        ...onset,
        seconds: TrackSeconds.make(Number.min(onset.seconds, SOUND_LENGTH)),
      };
    });

    return Music.make({
      energy: [Level.make(0), ...energy],
      grid: {
        anchors: anchorsOf(Tuple.make(first, second), upbeat),
        tempo,
      },
      lengthSeconds: SOUND_LENGTH,
      onsets: Array.sort(heard, BY_TIME),
      track: TRACK,
      version: MUSIC_VERSION,
    });
  },
);
