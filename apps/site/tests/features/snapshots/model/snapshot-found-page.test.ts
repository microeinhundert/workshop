import { assert, describe, it } from '@effect/vitest';
import { SnapshotCursorSchema } from '@studio/image-search/shared/model/snapshot-cursor.ts';
import { ProviderRateLimited, ProviderUnavailable } from '@studio/image-search/shared/model/snapshot-failures.ts';
import { ProviderStatusSchema, type SnapshotPage } from '@studio/image-search/shared/model/snapshot-page.ts';
import { Array } from 'effect';

import { MAX_FOUND_SNAPSHOTS } from '#src/features/snapshots/model/snapshot-find-request.ts';
import { foundPage } from '#src/features/snapshots/model/snapshot-found-page.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * A page of the given number of snapshots under the clean scan.
 */
const pageOf = (count: number): SnapshotPage => {
  return {
    scan: CLEAN_SCAN,
    snapshots: Array.map(Array.range(1, count), (pageId) => {
      return commonsSnapshotTakenOn(pageId, '2025-01-01');
    }),
  };
};

describe('A search page as a model reads it', () => {
  it('lists the snapshots of a page as they are, without a warning, under the licence mode it ran under', () => {
    const found = foundPage(pageOf(MAX_FOUND_SNAPSHOTS), 'noncommercial');

    assert.lengthOf(found.snapshots, MAX_FOUND_SNAPSHOTS);
    assert.deepStrictEqual(found.warnings, []);
    assert.strictEqual(found.licenceMode, 'noncommercial');
    assert.notProperty(found, 'nextCursor');
  });

  it('carries the cursor of the page after it', () => {
    const nextCursor = SnapshotCursorSchema.make('after-page-one');

    const found = foundPage(
      {
        ...pageOf(1),
        nextCursor,
      },
      'commercial',
    );

    assert.strictEqual(found.nextCursor, nextCursor);
  });

  it('says a stalled page stopped early, naming the provider that did not answer and its wait', () => {
    const found = foundPage(
      {
        ...pageOf(0),
        scan: {
          ...CLEAN_SCAN,
          providers: [
            {
              provider: 'openverse',
              status: ProviderStatusSchema.cases.Failed.make({
                message: 'Openverse asked to slow down',
                reason: ProviderRateLimited.make({
                  retryAfter: 30,
                }),
              }),
            },
          ],
          stalled: true,
        },
      },
      'commercial',
    );

    assert.deepStrictEqual(found.warnings, ['Openverse asked to slow down', 'Stopped early: openverse did not answer; call again later with nextCursor (after 30 s).']);
  });

  it('says a stalled page stopped early without a wait when the provider named none', () => {
    const found = foundPage(
      {
        ...pageOf(0),
        scan: {
          ...CLEAN_SCAN,
          providers: [
            {
              provider: 'flickr',
              status: ProviderStatusSchema.cases.Failed.make({
                message: 'Flickr could not be reached',
                reason: ProviderUnavailable.make(),
              }),
            },
          ],
          stalled: true,
        },
      },
      'commercial',
    );

    assert.deepStrictEqual(found.warnings, ['Flickr could not be reached', 'Stopped early: flickr did not answer; call again later with nextCursor.']);
  });

  it('warns of a provider that could not answer and of a search that stopped at its budget', () => {
    const found = foundPage(
      {
        ...pageOf(1),
        scan: {
          ...CLEAN_SCAN,
          isBudgetSpent: true,
          providers: [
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
      },
      'commercial',
    );

    assert.deepStrictEqual(found.warnings, ['Openverse asked to slow down; try again in 60 seconds', 'The search stopped at its request budget while a provider had more; continue with nextCursor for more.']);
  });
});
