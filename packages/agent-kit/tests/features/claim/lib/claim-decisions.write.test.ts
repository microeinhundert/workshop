import { assert, describe, it } from '@effect/vitest';
import { Duration } from 'effect';

import { mayWrite } from '#src/features/claim/lib/claim-decisions.ts';
import { claimOf } from '#tests/helpers/claim-facts.ts';
import { NOON } from '#tests/helpers/times.ts';

/**
 * How long before its claims' end a holder stops writing.
 */
const MARGIN = Duration.minutes(5);

/**
 * Whether a run may write where its only claim was created the given minutes before noon and is live for 120 minutes.
 */
const mayWriteAfter = (agoMinutes: number) => {
  return mayWrite({
    claims: [
      claimOf({
        agoMinutes,
        id: 1,
        run: 'a',
      }),
    ],
    margin: MARGIN,
    now: NOON,
    run: 'a',
  });
};

describe('The write decision of the claim protocol', () => {
  describe('writing the state of a task', () => {
    it('is allowed to the holder with more than the margin left', () => {
      assert.isTrue(
        mayWrite({
          claims: [
            claimOf({
              agoMinutes: 100,
              id: 1,
              run: 'a',
            }),
          ],
          margin: MARGIN,
          now: NOON,
          run: 'a',
        }),
      );
    });

    it('is refused to the holder within the margin of its claim’s end, the margin itself included', () => {
      assert.deepStrictEqual([mayWriteAfter(116), mayWriteAfter(115), mayWriteAfter(114)], [false, false, true]);
    });

    it('is allowed to the holder up to the end of its newest claim', () => {
      assert.isTrue(
        mayWrite({
          claims: [
            claimOf({
              agoMinutes: 116,
              id: 1,
              run: 'a',
            }),
            claimOf({
              agoMinutes: 10,
              id: 2,
              run: 'a',
            }),
          ],
          margin: MARGIN,
          now: NOON,
          run: 'a',
        }),
      );
    });

    it('is refused to a run that does not hold the task, or to one whose claims have expired', () => {
      assert.isFalse(
        mayWrite({
          claims: [
            claimOf({
              agoMinutes: 10,
              id: 1,
              run: 'a',
            }),
          ],
          margin: MARGIN,
          now: NOON,
          run: 'b',
        }),
      );
      assert.isFalse(
        mayWrite({
          claims: [
            claimOf({
              agoMinutes: 130,
              id: 1,
              run: 'a',
            }),
          ],
          margin: MARGIN,
          now: NOON,
          run: 'a',
        }),
      );
      assert.isFalse(
        mayWrite({
          claims: [],
          margin: MARGIN,
          now: NOON,
          run: 'a',
        }),
      );
    });

    it('is refused to a run whose newer claim lies above another run’s live claim, past the end of its own older one', () => {
      assert.isFalse(
        mayWrite({
          claims: [
            claimOf({
              agoMinutes: 116,
              id: 1,
              run: 'a',
            }),
            claimOf({
              agoMinutes: 30,
              id: 2,
              run: 'b',
            }),
            claimOf({
              agoMinutes: 1,
              id: 3,
              run: 'a',
            }),
          ],
          margin: MARGIN,
          now: NOON,
          run: 'a',
        }),
      );
    });
  });
});
