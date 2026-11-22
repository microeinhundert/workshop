import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, String } from 'effect';
import { UrlParams } from 'effect/http';

import { R2_DELETION_PAGE_SIZE } from '#src/app/r2-copy/api/r2-record-deleter.ts';
import { R2DeletionPageSchema } from '#src/app/r2-copy/model/r2-record-deletion.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { storedKeys, storeObject } from '#tests/helpers/bucket.ts';
import { responseJson } from '#tests/helpers/response-bodies.ts';
import { MIGRATION_TOKEN, type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * One R2 JSON record of each kind, for two users.
 */
const RECORD_KEYS = ['users/alice/credential', 'users/alice/drafts/draft', 'users/alice/jobs/draft/alone', 'users/alice/jobs/draft/group', 'users/alice/previews/draft/alone/v1/info', 'users/bob/drafts/other'];

/**
 * Image bytes in the same users' folders, including keys that share a record folder but not a record's exact shape.
 */
const IMAGE_KEYS = ['users/alice/images/reference', 'users/alice/results/draft/alone', 'users/alice/previews/draft/alone/v1/gallery-640.webp', 'users/alice/drafts/draft/attachment', 'users/alice/jobs/draft/alone/extra'];

/**
 * Stores each key with placeholder bytes.
 */
const storeKeys = (fixture: Studio, keys: readonly string[]) => {
  return Effect.forEach(
    keys,
    (key) => {
      return storeObject(fixture.bucket, key, 'bytes');
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * Asks the Worker for one deletion page in the given mode, after the given cursor, as one call of
 * `studio-db delete-r2-records` does, with the given token.
 */
const deletionRequest = (fixture: Studio, query: Readonly<Record<string, string>>, token = MIGRATION_TOKEN) => {
  return fixture.request(`${studioRoutes.r2Copy.deleteRecords.href()}?${UrlParams.toString(UrlParams.fromInput(query))}`, {
    headers: {
      'studio-migration-token': token,
    },
    method: 'POST',
    requestOrigin: null,
    user: null,
  });
};

/**
 * One deletion page the Worker answers for the given query.
 */
const deletionPage = Effect.fn('deletionPage')(function* (fixture: Studio, query: Readonly<Record<string, string>>) {
  const response = yield* deletionRequest(fixture, query);

  assert.strictEqual(response.status, 200);

  return yield* responseJson(response, R2DeletionPageSchema);
});

describe('Deletion of the R2 records', () => {
  it.effect('lists every record key with its counts by kind in a dry run and deletes nothing', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* storeKeys(fixture, [...RECORD_KEYS, ...IMAGE_KEYS]);

      const page = yield* deletionPage(fixture, {
        mode: 'dry-run',
      });

      assert.deepStrictEqual(page, {
        counts: {
          credentials: 1,
          drafts: 2,
          jobs: 2,
          previewDimensions: 1,
        },
        isDeleted: false,
        keys: Array.sort(RECORD_KEYS, String.Order),
      });
      assert.sameMembers(storedKeys(fixture.bucket), [...RECORD_KEYS, ...IMAGE_KEYS]);
    });
  });

  it.effect('deletes exactly the record keys and keeps the image bytes beside them', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* storeKeys(fixture, [...RECORD_KEYS, ...IMAGE_KEYS]);

      const page = yield* deletionPage(fixture, {
        mode: 'delete',
      });

      assert.isTrue(page.isDeleted);
      assert.sameMembers([...page.keys], RECORD_KEYS);
      assert.sameMembers(storedKeys(fixture.bucket), IMAGE_KEYS);
    });
  });

  it.effect('lists one bounded page per request and continues after the cursor it answers', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const drafts = Array.map(Array.range(1, R2_DELETION_PAGE_SIZE + 1), (index) => {
        return `users/alice/drafts/draft-${String.padStart(4, '0')(`${index}`)}`;
      });

      yield* storeKeys(fixture, drafts);

      const first = yield* deletionPage(fixture, {
        mode: 'dry-run',
      });

      const second = yield* deletionPage(fixture, {
        cursor: first.nextCursor ?? '',
        mode: 'dry-run',
      });

      assert.strictEqual(first.counts.drafts, R2_DELETION_PAGE_SIZE);
      assert.isDefined(first.nextCursor);
      assert.deepStrictEqual(second.keys, Array.takeRight(drafts, 1));
      assert.isUndefined(second.nextCursor);
    });
  });

  it.effect('deletes every record page by page when each request continues after the cursor the last one answered', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const drafts = Array.map(Array.range(1, R2_DELETION_PAGE_SIZE + 1), (index) => {
        return `users/alice/drafts/draft-${String.padStart(4, '0')(`${index}`)}`;
      });

      yield* storeKeys(fixture, [...drafts, ...IMAGE_KEYS]);

      const first = yield* deletionPage(fixture, {
        mode: 'delete',
      });

      const second = yield* deletionPage(fixture, {
        cursor: first.nextCursor ?? '',
        mode: 'delete',
      });

      assert.strictEqual(first.keys.length + second.keys.length, drafts.length);
      assert.sameMembers(storedKeys(fixture.bucket), IMAGE_KEYS);
    });
  });

  it.effect('rejects a request without a mode', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* deletionRequest(fixture, {});

      assert.strictEqual(response.status, 400);
    });
  });

  it.effect('rejects a deletion request without the migration token', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* storeKeys(fixture, RECORD_KEYS);

      const response = yield* deletionRequest(
        fixture,
        {
          mode: 'delete',
        },
        'wrong-token',
      );

      assert.strictEqual(response.status, 401);
      assert.sameMembers(storedKeys(fixture.bucket), RECORD_KEYS);
    });
  });
});
