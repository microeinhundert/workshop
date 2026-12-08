import { assert, layer } from '@effect/vitest';
import { answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Duration, Effect, Exit, MutableHashMap, Option, Ref, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import { UserStorage } from '#src/shared/api/r2-user-storage.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';
import { OperationError, type StudioFailure } from '#src/shared/model/studio-failures.ts';
import { Erasure, type UserErasure } from '#src/shared/model/user-erasure.ts';
import { generationRef, OWNER } from '#tests/helpers/addresses.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { completed, prepared } from '#tests/helpers/application-scenarios.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * How long after its generation a user may erase their data.
 */
const AFTER_FENCE = Duration.minutes(6);

/**
 * The user's stored files, by key.
 */
const storedFiles = Effect.gen(function* () {
  const { ports } = yield* ApplicationFixture;

  return ports.bucket.objects.pipe(MutableHashMap.keys, Array.fromIterable);
});

/**
 * The rows the user has in a table.
 */
const rowsOf = Effect.fn('rowsOf')(function* (table: string) {
  const { ports } = yield* ApplicationFixture;
  const { sql } = ports.imageNames;
  const rows = yield* sql`SELECT 1 FROM ${sql(table)}`;

  return rows.length;
});

/**
 * Saves a sealed key for the user, as connecting BFL does.
 */
const saveKey = Effect.gen(function* () {
  const { ports } = yield* ApplicationFixture;

  yield* ports.imageNames.sql`INSERT INTO credentials (user_id, provider, data, iv) VALUES (${OWNER}, 'bfl', 'data', 'iv')`;
});

/**
 * A completed generation, its draft, a snapshot collection and a favorite, long enough ago to be erased.
 */
const populated = Effect.gen(function* () {
  const setup = yield* completed;
  yield* setup.app.favorite(setup.ref);

  yield* setup.app.createSnapshotCollection(SnapshotCollectionIdSchema.make('trips'), 'Trips');
  yield* saveKey;
  yield* TestClock.adjust(AFTER_FENCE);

  return setup;
});

/**
 * An erasure that runs another request once right before it erases the records, which falls between its check that
 * nothing is running and the deletion.
 */
const beforeRecords = Effect.fnUntraced(function* <Requirements>(erasure: UserErasure, other: Effect.Effect<unknown, StudioFailure, Requirements>) {
  const context = yield* Effect.context<Requirements>();
  const once = yield* other.pipe(Effect.provideContext(context), Effect.cached);

  return Erasure.of({
    ...erasure,
    eraseRecords: (since) => {
      return Effect.andThen(once, erasure.eraseRecords(since));
    },
  });
});

/**
 * An erasure that runs another request once right after it erased the records, which falls between the deletion and
 * the decision whether the erasure went through.
 */
const afterRecords = Effect.fnUntraced(function* <Requirements>(erasure: UserErasure, other: Effect.Effect<unknown, StudioFailure, Requirements>) {
  const context = yield* Effect.context<Requirements>();

  return Erasure.of({
    ...erasure,
    eraseRecords: (since) => {
      return Effect.tap(erasure.eraseRecords(since), other.pipe(Effect.provideContext(context)));
    },
  });
});

layer(applicationLayer, {
  buildPerTest: true,
})('Erasing all of a user’s data', (it) => {
  it.effect('removes every draft, generation, upload, preview, result and collection and the saved key', () => {
    return Effect.gen(function* () {
      const { app } = yield* populated;
      yield* app.eraseAll();

      const keys = yield* storedFiles;

      const tables = yield* Effect.forEach(['drafts', 'generations', 'preview_dimensions', 'snapshot_collections', 'credentials'], rowsOf, {
        concurrency: 1,
      });

      assert.deepStrictEqual(keys, []);
      assert.deepStrictEqual(tables, [0, 0, 0, 0, 0]);
    });
  });

  it.effect('is safe to repeat', () => {
    return Effect.gen(function* () {
      const { app } = yield* populated;

      yield* app.eraseAll();
      const again = yield* app.eraseAll().pipe(Effect.exit);

      assert.isTrue(Exit.isSuccess(again));
    });
  });

  it.effect('refuses while a generation started minutes ago may still be running, and erases nothing', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* completed;

      const refusal = yield* app.eraseAll().pipe(Effect.flip);

      const state = yield* app.draftState({
        draftId: draft.id,
      });

      assert.strictEqual(refusal._tag, 'ValidationError');
      assert.strictEqual(state.id, draft.id);
    });
  });

  it.effect('refuses while a submission has claimed a draft and has no record yet', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      const { ports } = yield* ApplicationFixture;
      const attempt = yield* Ref.make<Exit.Exit<unknown, StudioFailure>>(Exit.void);

      const erasing = yield* detached((studio) => {
        return studio.eraseAll().pipe(Effect.exit);
      });

      answerNext(ports.generations.claims, (record) => {
        return erasing.pipe(
          Effect.tap((exit) => {
            return Ref.set(attempt, exit);
          }),
          Effect.andThen(ports.generations.repository.claim(record)),
        );
      });

      yield* app.generate(ref);

      const erasure = yield* Ref.get(attempt);

      const state = yield* app.draftState({
        draftId: draft.id,
      });

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(erasure), Struct.get('_tag')), Option.some('ValidationError'));
      assert.strictEqual(state.id, draft.id);
    });
  });

  it.effect('erases a draft created while the erasure runs, with its uploads, instead of leaving it behind', () => {
    return Effect.gen(function* () {
      const { app } = yield* populated;
      const { ports } = yield* ApplicationFixture;

      const creating = yield* detached((studio) => {
        return studio.create();
      });

      const erasure = yield* beforeRecords(ports.erasure, creating);

      yield* app.eraseAll().pipe(Effect.provideService(Erasure, erasure));

      const drafts = yield* rowsOf('drafts');
      assert.strictEqual(drafts, 0);
    });
  });

  it.effect('refuses and erases nothing when a submission claims a draft while the erasure runs', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* populated;
      const second = yield* prepared;
      const { ports } = yield* ApplicationFixture;

      const claiming = yield* detached((studio) => {
        return studio.generate(second.ref);
      });

      const erasure = yield* beforeRecords(ports.erasure, claiming);
      const refusal = yield* app.eraseAll().pipe(Effect.provideService(Erasure, erasure), Effect.flip);

      const state = yield* app.draftState({
        draftId: draft.id,
      });

      const generations = yield* rowsOf('generations');
      assert.strictEqual(refusal._tag, 'ValidationError');
      assert.strictEqual(state.id, draft.id);
      assert.isAbove(generations, 0);
      yield* expectSubmissions(2);
    });
  });

  it.effect('refuses, clears no files and reports no erasure when the recent work that blocked the batch is deleted before the check', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      const { ports } = yield* ApplicationFixture;
      yield* saveKey;
      yield* new UserStorage(ports.bucket, OWNER).putBlob('images/kept', {
        data: new Uint8Array(1),
        mime: 'image/png',
      });

      const erasure = yield* afterRecords(ports.erasure, app.deleteGeneration(ref));
      const exit = yield* app.eraseAll().pipe(Effect.provideService(Erasure, erasure), Effect.exit);

      const keys = yield* storedFiles;

      const records = yield* Effect.forEach(['drafts', 'credentials'], rowsOf, {
        concurrency: 1,
      });

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('ValidationError'));
      assert.deepStrictEqual(keys, [`users/${OWNER}/images/kept`]);
      assert.deepStrictEqual(records, [1, 1]);
    });
  });

  it.effect('refuses while a group submission has claimed a draft and has no group record yet', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;
      const { ports } = yield* ApplicationFixture;
      const attempt = yield* Ref.make<Exit.Exit<unknown, StudioFailure>>(Exit.void);

      const erasing = yield* detached((studio) => {
        return studio.eraseAll().pipe(Effect.exit);
      });

      answerNext(ports.generations.claims, (record) => {
        return erasing.pipe(
          Effect.tap((exit) => {
            return Ref.set(attempt, exit);
          }),
          Effect.andThen(ports.generations.repository.claim(record)),
        );
      });

      yield* app.submitGroup({
        ...generationRef(draft.id, 'group-request'),
        count: 1,
      });

      const erasure = yield* Ref.get(attempt);

      const state = yield* app.draftState({
        draftId: draft.id,
      });

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(erasure), Struct.get('_tag')), Option.some('ValidationError'));
      assert.strictEqual(state.id, draft.id);
    });
  });

  it.effect('erases once a group claim that never got its record is older than the grace', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;
      const { ports } = yield* ApplicationFixture;

      answerNext(ports.generations.claims, () => {
        return Effect.fail(
          OperationError.make({
            message: 'Storage unavailable',
          }),
        );
      });
      yield* Effect.flip(
        app.submitGroup({
          ...generationRef(draft.id, 'group-request'),
          count: 1,
        }),
      );

      const early = yield* Effect.flip(app.eraseAll());
      yield* TestClock.adjust(AFTER_FENCE);
      const erased = yield* app.eraseAll();

      assert.strictEqual(early._tag, 'ValidationError');
      assert.isTrue(erased.erased);
    });
  });

  it.effect('reports an erasure although a draft was created right after the records went', () => {
    return Effect.gen(function* () {
      const { app } = yield* populated;
      const { ports } = yield* ApplicationFixture;

      const creating = yield* detached((studio) => {
        return studio.create();
      });

      const erasure = yield* afterRecords(ports.erasure, creating);
      const erased = yield* app.eraseAll().pipe(Effect.provideService(Erasure, erasure));

      const drafts = yield* rowsOf('drafts');
      assert.isTrue(erased.erased);
      assert.strictEqual(drafts, 1);
    });
  });

  it.effect('leaves a submission that finds its draft erased unpaid', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* prepared;
      yield* TestClock.adjust(AFTER_FENCE);

      yield* app.eraseAll();
      const exit = yield* Effect.exit(app.generate(ref));

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('NotFoundError'));
      yield* expectSubmissions(0);
    });
  });
});
