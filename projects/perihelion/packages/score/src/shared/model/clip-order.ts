import { Array, Option } from 'effect';

import type { Placed } from '#src/shared/model/clip.ts';
import { type Refusal, refusalsOf, refusedBy, refusedUnless } from '#src/shared/model/refusal.ts';
import { BEAT_TOLERANCE } from '#src/shared/model/show-time.ts';

/**
 * Something that takes up beats of a Lane.
 */
export type Span = Pick<Placed, 'lengthBeats' | 'startBeat'>;

/**
 * The beat a Clip or a span ends on.
 */
export const endOf = ({ lengthBeats, startBeat }: Span) => {
  return startBeat + lengthBeats;
};

/**
 * The Clips of a Lane that start before the one before them ends. They may touch.
 */
export const orderRefusals = (clips: readonly Placed[]): readonly Refusal[] => {
  return refusalsOf(clips, ({ startBeat }, index) => {
    return Option.flatMap(Array.get(clips, index - 1), (before) => {
      const end = endOf(before);

      return refusedUnless(
        startBeat >= end - BEAT_TOLERANCE,
        refusedBy('clips-in-order', {
          issue: `the Clip starts at beat ${startBeat}, before ${before.id}, the one before it in its Lane, ends at beat ${end}`,
          path: ['clips', index, 'startBeat'],
        }),
      );
    });
  });
};
