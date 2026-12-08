import { assert, layer } from '@effect/vitest';
import { answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Duration, Effect, Exit, MutableHashMap, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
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

      assert.isTrue(Exit.isFailure(erasure));
      assert.strictEqual(state.id, draft.id);
    });
  });

  it.effect('leaves a submission that finds its draft erased unpaid', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* prepared;
      yield* TestClock.adjust(AFTER_FENCE);

      yield* app.eraseAll();
      const exit = yield* Effect.exit(app.generate(ref));

      assert.isTrue(Exit.isFailure(exit));
      yield* expectSubmissions(0);
    });
  });
});
