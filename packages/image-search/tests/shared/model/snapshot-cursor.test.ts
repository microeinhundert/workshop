import { assert, describe, it } from '@effect/vitest';

import { COMMONS_PAGE_SIZE } from '#src/features/commons/api/commons-requests.ts';
import { FLICKR_PAGE_SIZE } from '#src/features/flickr/api/flickr-requests.ts';
import { OPENVERSE_PAGE_SIZE } from '#src/features/openverse/api/openverse-requests.ts';
import { MAX_ROUND_CANDIDATES } from '#src/shared/model/snapshot-cursor.ts';

describe('The search cursor', () => {
  it('bounds how far into a round it can claim to be by the pages of the three providers together', () => {
    assert.strictEqual(MAX_ROUND_CANDIDATES, COMMONS_PAGE_SIZE + OPENVERSE_PAGE_SIZE + FLICKR_PAGE_SIZE);
    assert.strictEqual(MAX_ROUND_CANDIDATES, 120);
  });
});
