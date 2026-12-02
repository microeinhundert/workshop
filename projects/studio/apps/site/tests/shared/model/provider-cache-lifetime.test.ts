import { assert, describe, it } from '@effect/vitest';
import { Duration } from 'effect';

import { DETAIL_CACHE_LIFETIME, providerCacheLifetime, SEARCH_CACHE_LIFETIME } from '#src/shared/model/provider-cache-lifetime.ts';

describe('Provider cache lifetime', () => {
  it('keeps searches for 10 minutes and the answer about one photograph for 24 hours', () => {
    assert.deepStrictEqual([Duration.toMinutes(SEARCH_CACHE_LIFETIME), Duration.toHours(DETAIL_CACHE_LIFETIME)], [10, 24]);
  });

  it.each<{
    readonly address: string;
    readonly lifetime: Duration.Duration;
  }>([
    {
      address: 'https://api.openverse.org/v1/images/?page=1&q=Germany',
      lifetime: SEARCH_CACHE_LIFETIME,
    },
    {
      address: 'https://api.openverse.org/v1/images/9070e62d-f73b-41f9-b7aa-28f35a5ee13c/?',
      lifetime: DETAIL_CACHE_LIFETIME,
    },
    {
      address: 'https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=Germany',
      lifetime: SEARCH_CACHE_LIFETIME,
    },
    {
      address: 'https://commons.wikimedia.org/w/api.php?action=query&pageids=27562138&prop=imageinfo',
      lifetime: DETAIL_CACHE_LIFETIME,
    },
    {
      address: 'not an address',
      lifetime: SEARCH_CACHE_LIFETIME,
    },
  ])('keeps $address for its lifetime', ({ address, lifetime }) => {
    assert.deepStrictEqual(providerCacheLifetime(address), lifetime);
  });
});
