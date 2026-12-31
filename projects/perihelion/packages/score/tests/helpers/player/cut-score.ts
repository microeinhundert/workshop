import { Array } from 'effect';

import type { PlayedClip, PlayedScore } from '#tests/helpers/player/played-documents.ts';
import { entriesOf, namedHeads } from '#tests/helpers/player/played-entries.ts';

/**
 * A Clip and where it stands in its Score.
 */
export interface StandingClip {
  readonly clip: PlayedClip;
  readonly clipIndex: number;

  /**
   * The groups whose heads its entries name.
   */
  readonly groups: readonly string[];
  readonly laneIndex: number;
}

/**
 * Every Clip of a Score.
 */
export const standingClips = (score: PlayedScore): readonly StandingClip[] => {
  return Array.flatMap(score.Lanes, ({ Clips }, laneIndex) => {
    return Array.map(Clips, (clip, clipIndex) => {
      const named = Array.map(entriesOf(score, clip), (entry) => {
        return namedHeads(entry).group;
      });

      return {
        clip,
        clipIndex,
        groups: Array.dedupe(named),
        laneIndex,
      };
    });
  });
};

/**
 * `clip-clock`: the two halves of a Clip that is cut at a beat outside its fades.
 */
const halvesOf = (clip: PlayedClip, beat: number): readonly PlayedClip[] => {
  const passed = beat - clip.StartBeat;

  return [
    {
      ...clip,
      FadeOutBeats: 0,
      LengthBeats: passed,
    },
    {
      ...clip,
      FadeInBeats: 0,
      LengthBeats: clip.LengthBeats - passed,
      OffsetBeats: passed + (clip.OffsetBeats ?? 0),
      StartBeat: beat,
    },
  ];
};

/**
 * A Score with one of its Clips cut at a beat.
 */
export const cutAt = (score: PlayedScore, { clip, clipIndex, laneIndex }: StandingClip, beat: number): PlayedScore => {
  return {
    ...score,
    Lanes: Array.map(score.Lanes, (lane, index) => {
      if (index !== laneIndex) {
        return lane;
      }

      return {
        ...lane,
        Clips: Array.flatMap(lane.Clips, (other, otherIndex) => {
          if (otherIndex !== clipIndex) {
            return [other];
          }

          return halvesOf(clip, beat);
        }),
      };
    }),
  };
};
