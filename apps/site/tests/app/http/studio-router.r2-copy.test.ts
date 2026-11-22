import { assert, describe, it } from '@effect/vitest';
import { png } from '@studio/test-kit/png-images.ts';
import { answerNext } from '@studio/test-kit/scripted-operation.ts';
import { Array, Effect, String } from 'effect';

import { R2_COPY_PAGE_SIZE } from '#src/app/r2-copy/api/r2-record-copier.ts';
import { R2CopyProgressSchema } from '#src/app/r2-copy/model/r2-copy-progress.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { generationPath, ORIGIN, viewUrl } from '#tests/helpers/addresses.ts';
import { storeObject } from '#tests/helpers/bucket.ts';
import { draft } from '#tests/helpers/complete-draft.ts';
import { ownerAdapters } from '#tests/helpers/owner-storage.ts';
import { legacyDraft, legacyGeneration, legacyGroup, legacyTombstone, storeLegacyCredential, storeLegacyDraft, storeLegacyGeneration, storeLegacyGroup } from '#tests/helpers/r2-layout-records.ts';
import { html, responseJson } from '#tests/helpers/response-bodies.ts';
import { resultKey } from '#tests/helpers/storage-keys.ts';
import { MIGRATION_TOKEN, type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import { UNREADABLE_OBJECT } from '#tests/helpers/unreadable-object.ts';

/**
 * A second user whose records the bucket holds beside the owner's.
 */
const OTHER_USER = 'bob';

/**
 * The standalone generation the page tests open.
 */
const ALONE = {
  draftId: 'draft',
  requestId: 'alone',
};

/**
 * The bulk group the page tests open.
 */
const GROUP = {
  draftId: 'draft',
  requestId: 'group',
};

/**
 * More standalone generations than one page lists, so the copy takes two pages.
 */
const MANY_GENERATIONS = R2_COPY_PAGE_SIZE + 5;

/**
 * Asks the Worker to copy the next page of R2 records, as one call of `studio-db copy-r2` does, with the given token.
 */
const copyRequest = (fixture: Studio, token = MIGRATION_TOKEN) => {
  return fixture.request(studioRoutes.r2Copy.copy.href(), {
    headers: {
      'studio-migration-token': token,
    },
    method: 'POST',
    requestOrigin: null,
    user: null,
  });
};

/**
 * Copies the next page and answers the progress the Worker reports.
 */
const copyPage = Effect.fn('copyPage')(function* (fixture: Studio) {
  const response = yield* copyRequest(fixture);

  assert.strictEqual(response.status, 200);

  return yield* responseJson(response, R2CopyProgressSchema);
});

/**
 * Copies page after page until the Worker reports the copy done, as `studio-db copy-r2` does, and answers the final
 * progress with the number of requests it took.
 */
const copyUntilDone = Effect.fn('copyUntilDone')(function* (fixture: Studio) {
  const progress = yield* copyPage(fixture).pipe(
    Effect.repeat({
      until: (current) => {
        return current.isDone;
      },
    }),
  );

  return progress;
});

/**
 * Stores standalone finished generations `job-00`, `job-01`, … for a user in the R2 layout.
 */
const storeManyGenerations = (fixture: Studio, count: number, owner?: string) => {
  return Effect.forEach(
    Array.range(0, count - 1),
    (index) => {
      return storeLegacyGeneration(
        fixture.bucket,
        legacyGeneration({
          requestId: `job-${String.padStart(2, '0')(`${index}`)}`,
        }),
        owner,
      );
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * Stores a bulk group of two submitted members, `bgi_one` and `bgi_two`, with the members created in that order.
 */
const storeBulkGroup = Effect.fn('storeBulkGroup')(function* (fixture: Studio) {
  yield* storeLegacyGroup(fixture.bucket, legacyGroup(['bgi_one', 'bgi_two']));
  yield* storeLegacyGeneration(
    fixture.bucket,
    legacyGeneration({
      batchId: 'group',
      minutes: 1,
      requestId: 'bgi_one',
    }),
  );
  yield* storeLegacyGeneration(
    fixture.bucket,
    legacyGeneration({
      batchId: 'group',
      minutes: 2,
      requestId: 'bgi_two',
    }),
  );
});

/**
 * The owner's generation listing across all drafts, first page.
 */
const listedRequestIds = Effect.fn('listedRequestIds')(function* (fixture: Studio) {
  const page = yield* ownerAdapters(fixture.bucket, fixture.database).generations.listAll();

  return Array.map(page.items, (record) => {
    return record.requestId;
  });
});

describe('Copy of the R2 records', () => {
  it.effect('copies every user’s records one bounded page per request and resumes after the persisted cursor', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* storeManyGenerations(fixture, MANY_GENERATIONS);
      yield* storeManyGenerations(fixture, 1, OTHER_USER);

      const first = yield* copyPage(fixture);
      const finished = yield* copyUntilDone(fixture);

      assert.isFalse(first.isDone);
      assert.strictEqual(first.copied.generations, R2_COPY_PAGE_SIZE);
      assert.strictEqual(finished.copied.generations, MANY_GENERATIONS + 1);
      const listed = yield* listedRequestIds(fixture);
      assert.lengthOf(listed, MANY_GENERATIONS);
    });
  });

  it.effect('changes nothing when it runs again after the copy finished', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* storeLegacyDraft(fixture.bucket, legacyDraft());
      yield* copyUntilDone(fixture);
      const drafts = ownerAdapters(fixture.bucket, fixture.database).compositions;
      yield* drafts.save(draft().markSubmitted('edited', draft().updated));

      const again = yield* copyUntilDone(fixture);

      const stored = yield* drafts.get('draft').pipe(Effect.flatMap(Effect.fromOption));
      assert.deepStrictEqual(again, {
        copied: {
          credentials: 0,
          drafts: 1,
          generations: 0,
          groups: 0,
          previewDimensions: 0,
        },
        isDone: true,
        unconvertible: [],
      });
      assert.strictEqual(stored.lastJob, 'edited');
    });
  });

  it.effect('keeps a record the database already holds instead of replacing it', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const drafts = ownerAdapters(fixture.bucket, fixture.database).compositions;
      yield* drafts.save(draft().markSubmitted('kept', draft().updated));
      yield* storeLegacyDraft(fixture.bucket, legacyDraft());

      yield* copyUntilDone(fixture);

      const stored = yield* drafts.get('draft').pipe(Effect.flatMap(Effect.fromOption));
      assert.strictEqual(stored.lastJob, 'kept');
    });
  });

  it.effect('reports the records copied per type and every record it could not convert', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* storeLegacyDraft(fixture.bucket, legacyDraft());
      yield* storeBulkGroup(fixture);
      yield* storeLegacyGeneration(fixture.bucket, legacyTombstone('deleted'));
      yield* storeLegacyCredential(fixture.bucket);
      yield* storeObject(fixture.bucket, `users/alice/previews/draft/bgi_one/v1/info`, '{"height":512,"width":768}');
      yield* storeObject(fixture.bucket, `users/alice/previews/draft/bgi_one/v1/960.jpg`, new Uint8Array([1, 2, 3]));
      yield* storeObject(fixture.bucket, `users/alice/jobs/draft/broken`, 'not json');
      yield* storeObject(fixture.bucket, `users/alice/jobs/draft/unknown`, '{"status":"Ready"}');
      yield* storeLegacyDraft(
        fixture.bucket,
        legacyDraft({
          workflow: {
            schemaVersion: 1,
          },
        }),
        OTHER_USER,
      );

      const finished = yield* copyUntilDone(fixture);

      assert.deepStrictEqual(finished, {
        copied: {
          credentials: 1,
          drafts: 2,
          generations: 3,
          groups: 1,
          previewDimensions: 1,
        },
        isDone: true,
        unconvertible: [
          {
            key: 'users/alice/jobs/draft/broken',
            reason: 'Its content is not JSON: Expected a valid JSON string',
          },
          {
            key: 'users/alice/jobs/draft/unknown',
            reason: 'It is neither a generation nor a bulk group record of the R2 layout: as a generation, Missing key\n  at ["draftId"]; as a bulk group, Missing key\n  at ["draftId"]',
          },
          {
            key: 'users/bob/drafts/draft',
            reason: 'Its choices.workflow is not a schemaVersion 2 questionnaire record, so no answer was kept: Missing key\n  at ["confirmed"]',
          },
        ],
      });
    });
  });

  it.effect('fails the request and keeps the progress when a record’s body cannot be read, so the next run copies it', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* storeLegacyDraft(fixture.bucket, legacyDraft());
      answerNext(fixture.bucket.gets, () => {
        return Promise.resolve(UNREADABLE_OBJECT);
      });

      const failed = yield* copyRequest(fixture);
      const finished = yield* copyUntilDone(fixture);

      assert.strictEqual(failed.status, 503);
      assert.strictEqual(finished.copied.drafts, 1);
      assert.isEmpty(finished.unconvertible);
    });
  });

  it.effect('shows every copied generation in the gallery, on its detail page and on its group page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* storeLegacyDraft(fixture.bucket, legacyDraft());
      yield* storeLegacyGeneration(
        fixture.bucket,
        legacyGeneration({
          requestId: 'alone',
        }),
      );
      yield* storeObject(fixture.bucket, resultKey(ALONE), png());
      yield* storeBulkGroup(fixture);

      yield* copyUntilDone(fixture);

      const gallery = yield* html(fixture);
      const detail = yield* html(fixture, generationPath('results', ALONE));
      const group = yield* html(fixture, generationPath('groups', GROUP));
      assert.include(gallery, viewUrl(ALONE));
      assert.include(gallery, ORIGIN + generationPath('groups', GROUP));
      assert.include(detail, ORIGIN + generationPath('download', ALONE));
      assert.match(group, /bgi_one[\s\S]*bgi_two/u);
    });
  });

  it.effect('rejects a copy request without the migration token', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* copyRequest(fixture, 'wrong-token');

      assert.strictEqual(response.status, 401);
    });
  });

  it.effect('answers 503 until the database is migrated', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        isMigrated: false,
      });

      const response = yield* copyRequest(fixture);

      assert.strictEqual(response.status, 503);
    });
  });
});
