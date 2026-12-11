import { assert, describe, it } from '@effect/vitest';

import { decideClaim } from '#src/features/claim/lib/claim-decisions.ts';
import { claimOf } from '#tests/helpers/claim-facts.ts';
import { NOON } from '#tests/helpers/times.ts';

describe('The decisions of the claim protocol', () => {
  describe('winning a claim', () => {
    it('wins where it is the lowest live claim', () => {
      assert.isTrue(
        decideClaim({
          claims: [
            claimOf({
              agoMinutes: 0,
              id: 2,
              run: 'a',
            }),
            claimOf({
              agoMinutes: 0,
              id: 3,
              run: 'b',
            }),
          ],
          mineId: 2,
          now: NOON,
          run: 'a',
        }),
      );
    });

    it('loses to a live claim of another run with a lower id', () => {
      assert.isFalse(
        decideClaim({
          claims: [
            claimOf({
              agoMinutes: 1,
              id: 2,
              run: 'a',
            }),
            claimOf({
              agoMinutes: 0,
              id: 3,
              run: 'b',
            }),
          ],
          mineId: 3,
          now: NOON,
          run: 'b',
        }),
      );
    });

    it('wins over an expired claim of another run below it', () => {
      assert.isTrue(
        decideClaim({
          claims: [
            claimOf({
              agoMinutes: 130,
              id: 2,
              run: 'a',
            }),
            claimOf({
              agoMinutes: 0,
              id: 3,
              run: 'b',
            }),
          ],
          mineId: 3,
          now: NOON,
          run: 'b',
        }),
      );
    });

    it('wins a renewal below which only its own claims lie', () => {
      assert.isTrue(
        decideClaim({
          claims: [
            claimOf({
              agoMinutes: 60,
              id: 2,
              run: 'a',
            }),
            claimOf({
              agoMinutes: 0,
              id: 3,
              run: 'a',
            }),
          ],
          mineId: 3,
          now: NOON,
          run: 'a',
        }),
      );
    });

    it('loses a renewal below which another run holds a live claim', () => {
      assert.isFalse(
        decideClaim({
          claims: [
            claimOf({
              agoMinutes: 60,
              id: 2,
              run: 'a',
            }),
            claimOf({
              agoMinutes: 30,
              id: 3,
              run: 'b',
            }),
            claimOf({
              agoMinutes: 0,
              id: 4,
              run: 'a',
            }),
          ],
          mineId: 4,
          now: NOON,
          run: 'a',
        }),
      );
    });

    it('loses where its own claim is not in the list, has expired or is another run’s', () => {
      assert.isFalse(
        decideClaim({
          claims: [],
          mineId: 2,
          now: NOON,
          run: 'a',
        }),
      );
      assert.isFalse(
        decideClaim({
          claims: [
            claimOf({
              agoMinutes: 120,
              id: 2,
              run: 'a',
            }),
          ],
          mineId: 2,
          now: NOON,
          run: 'a',
        }),
      );
      assert.isFalse(
        decideClaim({
          claims: [
            claimOf({
              agoMinutes: 0,
              id: 2,
              run: 'b',
            }),
          ],
          mineId: 2,
          now: NOON,
          run: 'a',
        }),
      );
    });
  });
});
