import { Query } from '@effect/ui';
import { assert, describe, it } from '@effect/vitest';

import { ListFavorites, ListImages } from '#src/features/generations/client/listing-queries.ts';
import { RetryLibrary } from '#src/pages/library/library-page/library-page-commands.ts';

describe('Library retry', () => {
  it('loads again only the listing its filter shows', () => {
    const retry = RetryLibrary.make({
      filter: 'favorites',
    });

    assert.deepStrictEqual([Query.invalidatesEntry(retry, ListFavorites, {}), Query.invalidatesEntry(retry, ListImages, {})], [true, false]);
  });
});
