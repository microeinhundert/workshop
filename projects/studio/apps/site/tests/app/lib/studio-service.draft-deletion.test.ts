import { assert, layer } from '@effect/vitest';
import { answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Duration, Effect, Exit, Option, Ref, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import type { Studio } from '#src/app/lib/studio-service.ts';
import { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { DraftId, ImageId } from '#src/shared/model/identifiers.ts';
import { OperationError, type StudioFailure } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { completed, prepared } from '#tests/helpers/application-scenarios.ts';
import { beforeFirstChange } from '#tests/helpers/before-first-change.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * The ids of the scene and the person a draft holds.
 */
const uploadsOf = Effect.fn('uploadsOf')(function* (app: Studio, draftId: DraftId) {
  const { referenceMap } = yield* app.draftState({
    draftId,
  });

  return Array.map(referenceMap, ({ id }) => {
    return id;
  });
});

/**
 * Whether the user's image store holds an upload.
 */
const isStored = Effect.fn('isStored')(function* (id: ImageId) {
  const { ports } = yield* ApplicationFixture;
  const found = yield* ports.images.get(id);

  return Option.isSome(found);
});

layer(applicationLayer, {
  buildPerTest: true,
})('Deleting a draft', (it) => {
  it.effect('removes the draft and the uploads nothing else names', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;
      const uploads = yield* uploadsOf(app, draft.id);

      yield* app.deleteDraft({
        draftId: draft.id,
      });

      const failure = yield* app
        .draftState({
          draftId: draft.id,
        })
        .pipe(Effect.flip);

      const stored = yield* Effect.forEach(uploads, isStored, {
        concurrency: 1,
      });

      assert.strictEqual(failure._tag, 'NotFoundError');
      assert.deepStrictEqual(stored, [false, false]);
    });
  });

  it.effect('keeps an upload another draft names', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* completed;
      const uploads = yield* uploadsOf(app, draft.id);

      yield* app.edit({
        ...ref,
        instruction: 'Make it warmer',
      });

      yield* app.deleteGeneration(ref);
      yield* app.deleteDraft({
        draftId: draft.id,
      });

      const stored = yield* Effect.forEach(uploads, isStored, {
        concurrency: 1,
      });

      assert.deepStrictEqual(stored, [true, true]);
    });
  });

  it.effect('refuses a draft that has a generation, which keeps its draft and uploads', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* completed;
      const uploads = yield* uploadsOf(app, draft.id);

      const failure = yield* app
        .deleteDraft({
          draftId: draft.id,
        })
        .pipe(Effect.flip);

      const stored = yield* Effect.forEach(uploads, isStored, {
        concurrency: 1,
      });

      assert.strictEqual(failure._tag, 'ValidationError');
      assert.deepStrictEqual(stored, [true, true]);
    });
  });

  it.effect('deletes a draft whose generations were all deleted', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* completed;
      yield* app.deleteGeneration(ref);

      yield* app.deleteDraft({
        draftId: draft.id,
      });

      const exit = yield* Effect.exit(
        app.draftState({
          draftId: draft.id,
        }),
      );

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('NotFoundError'));
    });
  });

  it.effect('refuses a draft a submission claimed before its generation exists', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      const { ports } = yield* ApplicationFixture;

      const deleting = yield* detached((studio) => {
        return studio
          .deleteDraft({
            draftId: draft.id,
          })
          .pipe(Effect.exit);
      });

      const attempt = yield* Ref.make<Exit.Exit<unknown, StudioFailure>>(Exit.void);

      answerNext(ports.generations.claims, (record) => {
        return deleting.pipe(
          Effect.tap((exit) => {
            return Ref.set(attempt, exit);
          }),
          Effect.andThen(ports.generations.repository.claim(record)),
        );
      });

      yield* app.generate(ref);

      const deletion = yield* Ref.get(attempt);
      assert.deepStrictEqual(Option.map(Exit.findErrorOption(deletion), Struct.get('_tag')), Option.some('ValidationError'));

      const uploads = yield* uploadsOf(app, draft.id);

      const stored = yield* Effect.forEach(uploads, isStored, {
        concurrency: 1,
      });

      assert.deepStrictEqual(stored, [true, true]);
    });
  });

  it.effect('deletes a draft once a claim without a record is a minute old, and refuses it before', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      const { ports } = yield* ApplicationFixture;

      answerNext(ports.generations.claims, () => {
        return Effect.fail(
          OperationError.make({
            message: 'Storage unavailable',
          }),
        );
      });
      yield* Effect.flip(app.generate(ref));

      const early = yield* Effect.flip(
        app.deleteDraft({
          draftId: draft.id,
        }),
      );

      yield* TestClock.adjust(Duration.minutes(1));

      const deleted = yield* app.deleteDraft({
        draftId: draft.id,
      });

      assert.strictEqual(early._tag, 'ValidationError');
      assert.isTrue(deleted.deleted);
    });
  });

  it.effect('refuses a draft a group submission claimed before its group record exists', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;
      const { ports } = yield* ApplicationFixture;

      const deleting = yield* detached((studio) => {
        return studio
          .deleteDraft({
            draftId: draft.id,
          })
          .pipe(Effect.exit);
      });

      const attempt = yield* Ref.make<Exit.Exit<unknown, StudioFailure>>(Exit.void);

      answerNext(ports.generations.claims, (record) => {
        return deleting.pipe(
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

      const deletion = yield* Ref.get(attempt);

      const state = yield* app.draftState({
        draftId: draft.id,
      });

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(deletion), Struct.get('_tag')), Option.some('ValidationError'));
      assert.strictEqual(state.id, draft.id);
    });
  });

  it.effect('deletes a draft once a group claim that never got its record is a minute old', () => {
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

      const early = yield* Effect.flip(
        app.deleteDraft({
          draftId: draft.id,
        }),
      );

      yield* TestClock.adjust(Duration.minutes(1));

      const deleted = yield* app.deleteDraft({
        draftId: draft.id,
      });

      assert.strictEqual(early._tag, 'ValidationError');
      assert.isTrue(deleted.deleted);
    });
  });

  it.effect('leaves a submission that finds its draft deleted unpaid', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      const { ports } = yield* ApplicationFixture;

      const deleting = yield* detached((studio) => {
        return studio.deleteDraft({
          draftId: draft.id,
        });
      });

      const injected = yield* beforeFirstChange(ports.compositions, deleting);
      const refusal = yield* app.generate(ref).pipe(Effect.provideService(Compositions, injected.compositions), Effect.flip);
      const outcome = yield* Ref.get(injected.outcome);

      assert.isTrue(Option.exists(outcome, Exit.isSuccess));
      assert.strictEqual(refusal._tag, 'NotFoundError');
      yield* expectSubmissions(0);
    });
  });
});
