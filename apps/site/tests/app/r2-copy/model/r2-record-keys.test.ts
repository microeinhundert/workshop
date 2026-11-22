import { describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';

import { R2RecordKeySchema, recordKeyOf } from '#src/app/r2-copy/model/r2-record-keys.ts';

describe('R2 record keys', () => {
  it.each([
    {
      expected: R2RecordKeySchema.cases.Draft.make({
        userId: 'alice',
      }),
      key: 'users/alice/drafts/draft',
    },
    {
      expected: R2RecordKeySchema.cases.Job.make({
        userId: 'alice',
      }),
      key: 'users/alice/jobs/draft/request',
    },
    {
      expected: R2RecordKeySchema.cases.Credential.make({
        userId: 'alice',
      }),
      key: 'users/alice/credential',
    },
    {
      expected: R2RecordKeySchema.cases.PreviewDimensions.make({
        draftId: 'draft',
        requestId: 'request',
        userId: 'alice',
        version: 'v2',
      }),
      key: 'users/alice/previews/draft/request/v2/info',
    },
  ])('names the record at $key', ({ expected, key }) => {
    assertSome(recordKeyOf(key), expected);
  });

  it.each([
    {
      key: 'users/alice/images/scene-image',
    },
    {
      key: 'users/alice/results/draft/request',
    },
    {
      key: 'users/alice/previews/draft/request/v2/960.jpg',
    },
  ])('names no record at the image key $key', ({ key }) => {
    assertNone(recordKeyOf(key));
  });
});
