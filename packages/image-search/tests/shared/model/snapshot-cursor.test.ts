import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';

import { COMMONS_PAGE_SIZE } from '#src/features/commons/model/commons-page-size.ts';
import { FLICKR_PAGE_SIZE } from '#src/features/flickr/model/flickr-page-size.ts';
import { OPENVERSE_PAGE_SIZE } from '#src/features/openverse/model/openverse-page-size.ts';
import { CursorPositionSchema, MAX_ROUND_CANDIDATES } from '#src/shared/model/snapshot-cursor.ts';
import { openverseIdOf } from '#tests/helpers/snapshots.ts';

describe('The search cursor', () => {
  it('bounds how many photographs of a round it can claim were shown by the pages of the three providers together', () => {
    assert.strictEqual(MAX_ROUND_CANDIDATES, COMMONS_PAGE_SIZE + OPENVERSE_PAGE_SIZE + FLICKR_PAGE_SIZE);
    assert.strictEqual(MAX_ROUND_CANDIDATES, 120);
  });

  it.effect('fits the cursor limit when a round of the three providers has shown the most photographs it can, by their longest keys', () => {
    return Effect.gen(function* () {
      const cursor = yield* Schema.encodeEffect(CursorPositionSchema)({
        commons: {
          continue: 'gsroffset||',
          gsroffset: '1000',
        },
        flickr: 'start',
        openverse: 'start',
        resumed: {
          providers: ['commons', 'openverse', 'flickr'],
          shown: Array.makeBy(MAX_ROUND_CANDIDATES, (index) => {
            return openverseIdOf(index + 1);
          }),
        },
      });

      const decoded = yield* Schema.decodeEffect(CursorPositionSchema)(cursor);

      assert.lengthOf(decoded.resumed?.shown ?? [], MAX_ROUND_CANDIDATES);
    });
  });
});
