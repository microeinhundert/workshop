import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { Array, Effect, Layer, Option, Predicate } from 'effect';
import { TestConsole } from 'effect/testing';

import type { Studio } from '#src/app/lib/studio-service.ts';
import { ImageNames } from '#src/features/drafts/model/image-names.ts';
import { Images } from '#src/features/drafts/model/image-store.ts';
import type { DraftId, ImageId } from '#src/shared/model/identifiers.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { prepared } from '#tests/helpers/application-scenarios.ts';

/**
 * The id of the scene a draft holds.
 */
const sceneOf = Effect.fn('sceneOf')(function* (app: Studio, draftId: DraftId) {
  const { referenceMap } = yield* app.draftState({
    draftId,
  });

  const entry = yield* Effect.fromOption(
    Array.findFirst(referenceMap, (mapped) => {
      return mapped.key === 'scene';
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
 * The `upload_release_failed` lines the test console holds.
 */
const releaseFailures = Effect.gen(function* () {
  const lines = yield* TestConsole.logLines;

  return Array.filter(lines, (line) => {
    return Predicate.hasProperty(line, 'message') && line.message === 'upload_release_failed';
  });
});

/**
 * A registry of names whose lookup fails with a typed failure.
 */
const failingNames = ImageNames.of({
  isNamed: () => {
    return Effect.fail(
      OperationError.make({
        message: 'D1 is gone',
      }),
    );
  },
});

/**
 * A registry of names whose lookup dies.
 */
const dyingNames = ImageNames.of({
  isNamed: () => {
    return Effect.die('D1 is gone');
  },
});

/**
 * Replaces the scene of a prepared draft, answering the id of the upload it replaced and the replacement to run.
 */
const replacing = Effect.gen(function* () {
  const { app, draft } = yield* prepared;
  const replaced = yield* sceneOf(app, draft.id);

  return {
    replace: app.attachImage({
      draftId: draft.id,
      file: {},
      purpose: '',
      role: 'scene',
    }),
    replaced,
  };
});

layer(Layer.merge(applicationLayer, structuredLogs), {
  buildPerTest: true,
})('Releasing an upload that fails', (it) => {
  it.effect('keeps the upload and logs it when the registry of names fails, and the edit still succeeds', () => {
    return Effect.gen(function* () {
      const { replace, replaced } = yield* replacing;
      yield* replace.pipe(Effect.provideService(ImageNames, failingNames));
      const logged = yield* releaseFailures;
      const stored = yield* isStored(replaced);

      assert.isTrue(stored);
      assert.strictEqual(logged.length, 1);
      assert.deepNestedInclude(logged[0], {
        'annotations.imageId': replaced,
      });
    });
  });

  it.effect('keeps the upload and logs it when the registry of names dies, and the edit still succeeds', () => {
    return Effect.gen(function* () {
      const { replace, replaced } = yield* replacing;
      yield* replace.pipe(Effect.provideService(ImageNames, dyingNames));
      const logged = yield* releaseFailures;
      const stored = yield* isStored(replaced);

      assert.isTrue(stored);
      assert.strictEqual(logged.length, 1);
    });
  });

  it.effect('logs it and succeeds when the removal dies', () => {
    return Effect.gen(function* () {
      const { replace, replaced } = yield* replacing;
      const { ports } = yield* ApplicationFixture;

      yield* replace.pipe(
        Effect.provideService(
          Images,
          Images.of({
            ...ports.images,
            remove: () => {
              return Effect.die('R2 is gone');
            },
          }),
        ),
      );
      const logged = yield* releaseFailures;
      const stored = yield* isStored(replaced);

      assert.isTrue(stored);
      assert.strictEqual(logged.length, 1);
    });
  });
});
