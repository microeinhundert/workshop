import { assert, describe, it } from '@effect/vitest';
import { ProviderRateLimited } from '@microeinhundert/studio-image-search/shared/model/snapshot-failures.ts';
import { ProviderStatusSchema, type SnapshotPage } from '@microeinhundert/studio-image-search/shared/model/snapshot-page.ts';
import { Array } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { NO_SEARCH_NOTICES } from '#src/features/snapshots/model/snapshot-search-notices.ts';
import { galleryNotices } from '#src/pages/snapshots/snapshots-page/snapshots-page-props.ts';
import { CLEAN_SCAN } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * A page whose scan asked Openverse to slow down and Commons answered.
 */
const RATE_LIMITED_PAGE: SnapshotPage = {
  scan: {
    ...CLEAN_SCAN,
    providers: [
      {
        provider: 'commons',
        status: ProviderStatusSchema.cases.Ok.make({}),
      },
      {
        provider: 'openverse',
        status: ProviderStatusSchema.cases.Failed.make({
          message: 'Openverse asked to slow down; try again in 60 seconds',
          reason: ProviderRateLimited.make({
            retryAfter: 60,
          }),
        }),
      },
    ],
  },
  snapshots: [],
};

/**
 * A search that loaded one page.
 */
const loaded = (page: SnapshotPage) => {
  return AsyncResult.success({
    pages: [page],
  });
};

describe('Snapshots page notices', () => {
  it('are none while the scan loads', () => {
    assert.deepStrictEqual(galleryNotices(AsyncResult.initial()), NO_SEARCH_NOTICES);
  });

  it('name the provider that was rate limited and the Openverse page without capture dates', () => {
    const notices = galleryNotices(loaded(RATE_LIMITED_PAGE));

    assert.deepStrictEqual(
      Array.map(notices.issues, ({ key }) => {
        return key;
      }),
      ['openverse'],
    );
    assert.deepStrictEqual(
      Array.map(notices.about, ({ key }) => {
        return key;
      }),
      ['openverse'],
    );
    assert.include(notices.issues[0]?.text, 'asked to wait 60 s');
  });
});
