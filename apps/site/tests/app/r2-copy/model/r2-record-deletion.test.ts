import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Option } from 'effect';

import { addDeletionPage, EMPTY_DELETION_RUN, incompleteDeletion, type R2DeletionRun, recordCountsOf, unapprovedDeletion } from '#src/app/r2-copy/model/r2-record-deletion.ts';
import { R2RecordKeySchema } from '#src/app/r2-copy/model/r2-record-keys.ts';

/**
 * A dry run that matched one credential, two drafts, three jobs and four preview dimensions.
 */
const DRY_RUN: R2DeletionRun = {
  counts: {
    credentials: 1,
    drafts: 2,
    jobs: 3,
    previewDimensions: 4,
  },
  keys: ['users/alice/credential'],
};

describe('R2 record deletion', () => {
  it('counts record keys by kind', () => {
    const counts = recordCountsOf([
      R2RecordKeySchema.cases.Draft.make({
        userId: 'alice',
      }),
      R2RecordKeySchema.cases.Draft.make({
        userId: 'bob',
      }),
      R2RecordKeySchema.cases.Job.make({
        userId: 'alice',
      }),
      R2RecordKeySchema.cases.PreviewDimensions.make({
        draftId: 'draft',
        requestId: 'request',
        userId: 'alice',
        version: 'v1',
      }),
    ]);

    assert.deepStrictEqual(counts, {
      credentials: 0,
      drafts: 2,
      jobs: 1,
      previewDimensions: 1,
    });
  });

  it('adds a page to a run, summing counts and keeping keys in listing order', () => {
    const run = addDeletionPage(DRY_RUN, {
      counts: {
        credentials: 0,
        drafts: 1,
        jobs: 0,
        previewDimensions: 0,
      },
      isDeleted: false,
      keys: ['users/bob/drafts/draft'],
    });

    assert.deepStrictEqual(run, {
      counts: {
        credentials: 1,
        drafts: 3,
        jobs: 3,
        previewDimensions: 4,
      },
      keys: ['users/alice/credential', 'users/bob/drafts/draft'],
    });
  });

  it('admits a delete whose approved total is the dry run’s total', () => {
    assertNone(unapprovedDeletion(DRY_RUN, Option.some(10)));
  });

  it('refuses a delete whose approved total differs from the dry run’s', () => {
    assertSome(unapprovedDeletion(DRY_RUN, Option.some(9)), 'The dry run matched 10 records, not the approved 9; nothing was deleted');
  });

  it('refuses a delete without an approved total', () => {
    assertSome(unapprovedDeletion(DRY_RUN, Option.none()), '--delete needs --expected-total with the total of the approved dry run (now 10)');
  });

  it('admits a delete that removed exactly the approved records and left none', () => {
    assertNone(incompleteDeletion(DRY_RUN, DRY_RUN, EMPTY_DELETION_RUN));
  });

  it('reports a delete that removed another number of records than approved', () => {
    assertSome(incompleteDeletion(DRY_RUN, EMPTY_DELETION_RUN, EMPTY_DELETION_RUN), 'Deleted 0 records, not the approved 10');
  });

  it('reports records that remain after the delete', () => {
    assertSome(incompleteDeletion(DRY_RUN, DRY_RUN, DRY_RUN), '10 records remain after the delete; run it again after a new dry run');
  });
});
