import { LookupTable } from '@microeinhundert/effect-kit';

import type { SnapshotProviderName } from '#src/shared/model/snapshot-id.ts';

/**
 * How many candidates one search asks each provider for, the most its page may hold: a page with more is no answer the
 * finder can page through, since its round would outgrow what a cursor can hold. Commons and Flickr are asked for the
 * most a page of the gallery needs before its filters; Openverse for the most an anonymous client may ask for, so every
 * search is the same size whether the client is registered or not.
 */
export const PROVIDER_PAGE_SIZES = LookupTable.make<SnapshotProviderName, number>({
  commons: 50,
  flickr: 50,
  openverse: 20,
});
