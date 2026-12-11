import { describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { DateTime } from 'effect';

import { holderOf, holdingOf } from '#src/features/claim/lib/claim-decisions.ts';
import { claimOf } from '#tests/helpers/claim-facts.ts';
import { NOON } from '#tests/helpers/times.ts';

describe('The holder of the claim protocol', () => {
  describe('the holder of a task', () => {
    it('is nobody without claims, or where every claim has expired', () => {
      assertNone(holderOf([], NOON));
      assertNone(
        holderOf(
          [
            claimOf({
              agoMinutes: 120,
              id: 1,
              run: 'a',
            }),
          ],
          NOON,
        ),
      );
    });

    it('is the run of the live claim with the lowest id, whatever the order of the list', () => {
      assertSome(
        holderOf(
          [
            claimOf({
              agoMinutes: 1,
              id: 5,
              run: 'b',
            }),
            claimOf({
              agoMinutes: 10,
              id: 3,
              run: 'a',
            }),
          ],
          NOON,
        ),
        'a',
      );
    });

    it('skips an expired claim of a lower id', () => {
      assertSome(
        holderOf(
          [
            claimOf({
              agoMinutes: 200,
              id: 1,
              run: 'a',
            }),
            claimOf({
              agoMinutes: 10,
              id: 2,
              run: 'b',
            }),
          ],
          NOON,
        ),
        'b',
      );
    });

    it('holds until the latest end of the holder’s own claims that win', () => {
      const holding = holdingOf(
        [
          claimOf({
            agoMinutes: 100,
            id: 1,
            run: 'a',
          }),
          claimOf({
            agoMinutes: 10,
            id: 4,
            run: 'a',
          }),
          claimOf({
            agoMinutes: 5,
            id: 3,
            run: 'b',
          }),
        ],
        NOON,
      );

      assertSome(holding, {
        run: 'a',
        until: DateTime.add(NOON, {
          minutes: 20,
        }),
      });
    });

    it('does not count a claim of the holder that another run’s live claim lies below', () => {
      const holding = holdingOf(
        [
          claimOf({
            agoMinutes: 100,
            id: 1,
            run: 'a',
          }),
          claimOf({
            agoMinutes: 5,
            id: 3,
            run: 'b',
          }),
          claimOf({
            agoMinutes: 4,
            id: 4,
            run: 'a',
          }),
        ],
        NOON,
      );

      assertSome(holding, {
        run: 'a',
        until: DateTime.add(NOON, {
          minutes: 20,
        }),
      });
    });
  });
});
