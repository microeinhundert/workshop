import { assert, describe, it } from '@effect/vitest';

import { startsAtNewest } from '#src/features/generations/model/listing-start.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';

describe('Listing start', () => {
  it('starts a page without a cursor at the newest entry', () => {
    assert.isTrue(startsAtNewest({}));
  });

  it('starts a page with a cursor after it', () => {
    assert.isFalse(
      startsAtNewest({
        cursor: ListingCursorSchema.make('next'),
      }),
    );
  });
});
