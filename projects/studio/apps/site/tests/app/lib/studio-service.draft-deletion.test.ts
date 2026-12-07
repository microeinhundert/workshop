import { assert, layer } from '@effect/vitest';
import { answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Exit, Option, Ref } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import { type CompositionRepository, Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { DraftId, ImageId } from '#src/shared/model/identifiers.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { completed, prepared } from '#tests/helpers/application-scenarios.ts';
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

/**
 * A draft repository that runs another request before its first change or discard, which falls between a request's
 * preparation and its write to the draft.
 */
const beforeWrite = Effect.fnUntraced(function* <Requirements>(compositions: CompositionRepository, other: Effect.Effect<unknown, StudioFailure, Requirements>) {
  const context = yield* Effect.context<Requirements>();
  const once = yield* other.pipe(Effect.provideContext(context), Effect.cached);

  return Compositions.of({
    ...compositions,
    change: (id, change) => {
      return Effect.andThen(once, compositions.change(id, change));
    },
  });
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

      assert.isTrue(Exit.isFailure(exit));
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
      assert.isTrue(Exit.isFailure(deletion));

      const uploads = yield* uploadsOf(app, draft.id);

      const stored = yield* Effect.forEach(uploads, isStored, {
        concurrency: 1,
      });

      assert.deepStrictEqual(stored, [true, true]);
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

      const compositions = yield* beforeWrite(ports.compositions, deleting);
      const exit = yield* app.generate(ref).pipe(Effect.provideService(Compositions, compositions), Effect.exit);

      assert.isTrue(Exit.isFailure(exit));
      yield* expectSubmissions(0);
    });
  });
});
