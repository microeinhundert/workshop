import { assert, layer } from '@effect/vitest';
import { answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Exit, Option } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import { type CompositionRepository, Compositions } from '#src/features/drafts/model/composition-repository.ts';
import { ReferenceKeySchema } from '#src/features/drafts/model/reference-images.ts';
import type { DraftId, ImageId } from '#src/shared/model/identifiers.ts';
import { PreviewKeySchema } from '#src/shared/model/preview-key.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { completed, prepared } from '#tests/helpers/application-scenarios.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * The versioned key a preview of an upload is cached under.
 */
const PREVIEW_KEY = PreviewKeySchema.make('tile-640');

/**
 * The id of the image a draft holds under a key of its reference map.
 */
const imageOf = Effect.fn('imageOf')(function* (app: Studio, draftId: DraftId, slot: string) {
  const { referenceMap } = yield* app.draftState({
    draftId,
  });

  const entry = yield* Effect.fromOption(
    Array.findFirst(referenceMap, (mapped) => {
      return mapped.key === slot;
    }),
  );

  return entry.id;
});

/**
 * Whether the user's image store still holds an upload.
 */
const isStored = Effect.fn('isStored')(function* (id: ImageId) {
  const { ports } = yield* ApplicationFixture;
  const found = yield* ports.images.get(id);

  return Option.isSome(found);
});

/**
 * Asserts whether the user's image store holds an upload.
 */
const expectStored = Effect.fn('expectStored')(function* (id: ImageId, expected: boolean) {
  const stored = yield* isStored(id);

  assert.strictEqual(stored, expected);
});

/**
 * Attaches a new image as the scene of a draft, replacing the one it holds.
 */
const replaceScene = (app: Studio, draftId: DraftId) => {
  return app.attachImage({
    draftId,
    file: {},
    purpose: '',
    role: 'scene',
  });
};

/**
 * A draft repository that runs another request before its first change, which falls between a submission's preparation and
 * its claim of the draft.
 */
const beforeClaim = Effect.fnUntraced(function* <Requirements>(compositions: CompositionRepository, other: Effect.Effect<unknown, StudioFailure, Requirements>) {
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
})('Removing an upload a draft replaced', (it) => {
  it.effect('removes the replaced upload and its preview once nothing names it', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;
      const { ports } = yield* ApplicationFixture;
      const replaced = yield* imageOf(app, draft.id, 'scene');
      yield* ports.images.putPreview(replaced, PREVIEW_KEY, {
        data: new Uint8Array(1),
        mime: 'image/jpeg',
      });

      yield* replaceScene(app, draft.id);

      const preview = yield* ports.images.getPreview(replaced, PREVIEW_KEY);
      yield* expectStored(replaced, false);
      assert.isTrue(Option.isNone(preview));
    });
  });

  it.effect('keeps the upload the draft holds now', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;
      yield* replaceScene(app, draft.id);

      const scene = yield* imageOf(app, draft.id, 'scene');

      yield* expectStored(scene, true);
    });
  });

  it.effect('keeps a replaced upload a generation was submitted with', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* completed;
      const submittedWith = yield* imageOf(app, draft.id, 'scene');

      yield* replaceScene(app, draft.id);

      yield* expectStored(submittedWith, true);
    });
  });

  it.effect('keeps a replaced upload another draft still names', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* completed;
      const shared = yield* imageOf(app, draft.id, 'scene');

      const child = yield* app.edit({
        ...ref,
        instruction: 'Make it warmer',
      });

      yield* app.deleteGeneration(ref);

      yield* replaceScene(app, draft.id);

      yield* expectStored(shared, true);

      yield* replaceScene(app, child.id);

      yield* expectStored(shared, false);
    });
  });

  it.effect('removes the upload of an optional reference that was removed', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;
      const key = ReferenceKeySchema.make('outfit');

      yield* app.attachImage({
        draftId: draft.id,
        file: {},
        purpose: 'outfit',
        referenceKey: key,
        role: 'reference',
      });

      const outfit = yield* imageOf(app, draft.id, 'outfit');

      yield* app.removeReference({
        draftId: draft.id,
        referenceKey: key,
      });

      yield* expectStored(outfit, false);
    });
  });

  it.effect('keeps a replaced upload while a submission claimed the draft and has no record yet', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      const { ports } = yield* ApplicationFixture;
      const submittedWith = yield* imageOf(app, draft.id, 'scene');

      const replacing = yield* detached((studio) => {
        return replaceScene(studio, draft.id);
      });

      answerNext(ports.generations.claims, (record) => {
        return replacing.pipe(Effect.andThen(ports.generations.repository.claim(record)));
      });

      yield* app.generate(ref);

      yield* expectStored(submittedWith, true);
    });
  });

  it.effect('refuses a submission prepared from an upload the draft replaced meanwhile, paying nothing', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      const { ports } = yield* ApplicationFixture;

      const replacing = yield* detached((studio) => {
        return replaceScene(studio, draft.id);
      });

      const compositions = yield* beforeClaim(ports.compositions, replacing);
      const exit = yield* app.generate(ref).pipe(Effect.provideService(Compositions, compositions), Effect.exit);

      assert.isTrue(Exit.isFailure(exit));
      yield* expectSubmissions(0);
    });
  });
});
