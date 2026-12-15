import { assert, layer } from '@effect/vitest';
import { answerAlways, answerNext, forgetCalls, forkUntilSleeping, recordedCalls, structuredLogs } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, Layer, Option, pipe, Predicate, Schema, String } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import type { PreviewRequest } from '#src/features/results/model/preview-spec.ts';
import { PREVIEW_VERSION } from '#src/shared/lib/preview-images.ts';
import { type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { completed, prepared, submitted } from '#tests/helpers/application-scenarios.ts';
import { endedWithin } from '#tests/helpers/bounded-waits.ts';
import { isStored, keysUnder } from '#tests/helpers/bucket.ts';
import { checkGeneration } from '#tests/helpers/generation-checks.ts';
import { beforeFirstPut } from '#tests/helpers/put-hooks.ts';
import { previewPrefix, resultKey } from '#tests/helpers/storage-keys.ts';

/**
 * A request for the 320-pixel tile preview.
 */
const TILE_320: PreviewRequest = {
  version: PREVIEW_VERSION,
  view: 'tile',
  width: 320,
};

/**
 * A request for the 960-pixel detail preview, which is rendered when it is first requested.
 */
const DETAIL_960: PreviewRequest = {
  version: PREVIEW_VERSION,
  view: 'detail',
  width: 960,
};

/**
 * Deletes a generation just before the first write to a storage key under the given prefix lands.
 */
const deleteBeforeWrite = Effect.fn('deleteBeforeWrite')(function* (ref: GenerationRef, prefix: string) {
  const applicationFixture = yield* ApplicationFixture;

  const action = yield* detached((app) => {
    return app.deleteGeneration(ref);
  });

  beforeFirstPut(
    applicationFixture.ports.bucket,
    (write) => {
      return Effect.succeed(pipe(write.key, String.startsWith(prefix)));
    },
    action,
  );
});

/**
 * How long the confirmation of a stored file takes, on the test clock.
 */
const CONFIRMATION_TIME = Duration.seconds(1);

/**
 * The wire form of a generation reference, as storage keys spell it.
 */
const wireRef = Schema.encodeEffect(GenerationRefSchema);

/**
 * How many previews the renderer rendered.
 */
const renders = ApplicationFixture.useSync((applicationFixture) => {
  return recordedCalls(applicationFixture.ports.previewRenderer.render).length;
});

/**
 * Forgets the previews rendered so far, so a case counts only the renders of its act phase.
 */
const forgetRenders = ApplicationFixture.useSync((applicationFixture) => {
  forgetCalls(applicationFixture.ports.previewRenderer.render);
});

layer(Layer.merge(applicationLayer, structuredLogs), {
  buildPerTest: true,
})('Stored results', (it) => {
  it.effect('downloads the original byte for byte', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;

      const original = yield* app.download(ref);

      const bytes = yield* original.asset.readBytes;
      assert.deepStrictEqual(bytes, applicationFixture.bytes);
    });
  });

  it.effect('renders a preview from ranged reads of the original', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;

      const preview = yield* app.image(ref, TILE_320);

      const bytes = yield* preview.readBytes;
      assert.deepStrictEqual(bytes, applicationFixture.bytes.slice(0, 16));
    });
  });

  it.effect('renders a preview once, when it is first requested', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      yield* forgetRenders;

      yield* app.image(ref, DETAIL_960);
      yield* app.image(ref, DETAIL_960);

      const rendered = yield* renders;
      assert.strictEqual(rendered, 1);
    });
  });

  it.effect('inspects the original once for its detail description', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;

      yield* app.resultInfo(ref);
      yield* app.resultInfo(ref);

      assert.lengthOf(recordedCalls(applicationFixture.ports.previewRenderer.inspect), 1);
    });
  });

  it.effect('rejects an unsupported preview width before rendering', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      yield* forgetRenders;

      const failure = yield* Effect.flip(
        app.image(ref, {
          version: PREVIEW_VERSION,
          view: 'detail',
          width: 999_999,
        }),
      );

      assert.strictEqual(failure._tag, 'ValidationError');
      const rendered = yield* renders;
      assert.strictEqual(rendered, 0);
    });
  });

  it.effect('does not serve a cached preview of a deleted generation', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      yield* app.image(ref, TILE_320);

      yield* app.deleteGeneration(ref);

      const failure = yield* Effect.flip(app.image(ref, TILE_320));
      assert.strictEqual(failure._tag, 'NotFoundError');
    });
  });

  it.effect('purges a preview whose generation was deleted while it was cached', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      const wire = yield* wireRef(ref);
      yield* deleteBeforeWrite(ref, previewPrefix(wire));

      const failure = yield* Effect.flip(app.image(ref, DETAIL_960));

      assert.strictEqual(failure._tag, 'NotFoundError');
      assert.deepStrictEqual(keysUnder(applicationFixture.ports.bucket, previewPrefix(wire)), []);
    });
  });

  it.effect('purges a preview whose request is interrupted between its write and its confirmation', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      const wire = yield* wireRef(ref);

      const deletion = yield* detached((studio) => {
        return studio.deleteGeneration(ref);
      });

      beforeFirstPut(
        applicationFixture.ports.bucket,
        (write) => {
          return Effect.succeed(pipe(write.key, String.startsWith(previewPrefix(wire))));
        },
        deletion.pipe(
          Effect.andThen(
            Effect.sync(() => {
              answerNext(applicationFixture.ports.generations.reads, () => {
                return Effect.sleep(CONFIRMATION_TIME).pipe(Effect.andThen(applicationFixture.ports.generations.repository.get(ref)));
              });
            }),
          ),
        ),
      );

      const requesting = yield* forkUntilSleeping(app.image(ref, DETAIL_960), CONFIRMATION_TIME);

      const interrupting = yield* Effect.forkChild(Fiber.interrupt(requesting), {
        startImmediately: true,
      });

      yield* TestClock.adjust(CONFIRMATION_TIME);
      const ended = yield* endedWithin(interrupting);

      assert.isTrue(Option.isSome(ended));
      assert.deepStrictEqual(keysUnder(applicationFixture.ports.bucket, previewPrefix(wire)), []);
    });
  });

  it.effect('purges an original whose generation was deleted while it was stored', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* prepared;
      yield* app.generate(ref);
      const wire = yield* wireRef(ref);
      yield* deleteBeforeWrite(ref, resultKey(wire));

      const failure = yield* Effect.flip(checkGeneration(app, ref));

      assert.strictEqual(failure._tag, 'NotFoundError');
      assert.isFalse(isStored(applicationFixture.ports.bucket, resultKey(wire)));
    });
  });

  it.effect('keeps the original of a ready generation when the access check after storing a preview fails', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      const wire = yield* wireRef(ref);

      beforeFirstPut(
        applicationFixture.ports.bucket,
        (write) => {
          return Effect.succeed(pipe(write.key, String.startsWith(previewPrefix(wire))));
        },
        Effect.sync(() => {
          answerNext(applicationFixture.ports.generations.reads, () => {
            return Effect.fail(
              OperationError.make({
                message: 'Studio could not complete this operation',
              }),
            );
          });
        }),
      );

      const failure = yield* Effect.flip(app.image(ref, DETAIL_960));

      assert.strictEqual(failure._tag, 'OperationError');
      assert.isTrue(isStored(applicationFixture.ports.bucket, resultKey(wire)));
    });
  });

  it.effect('answers a preview whose generation stands without a result when its file could not be removed', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      const pending = yield* applicationFixture.ports.generations.get(ref);
      yield* checkGeneration(app, ref);
      const wire = yield* wireRef(ref);

      beforeFirstPut(
        applicationFixture.ports.bucket,
        (write) => {
          return Effect.succeed(pipe(write.key, String.startsWith(previewPrefix(wire))));
        },
        Effect.sync(() => {
          answerNext(applicationFixture.ports.generations.reads, () => {
            return Effect.succeed(pending);
          });
          answerAlways(applicationFixture.ports.bucket.deletes, () => {
            return Promise.reject(new Error('The bucket could not delete the preview'));
          });
        }),
      );

      yield* app.image(ref, DETAIL_960);

      const lines = yield* TestConsole.logLines;
      assert.deepStrictEqual(
        Array.findFirst(lines, (line) => {
          return Predicate.hasProperty(line, 'message') && line.message === 'derived_file_unpurged';
        }),
        Option.some({
          annotations: {
            failure: 'OperationError',
          },
          message: 'derived_file_unpurged',
        }),
      );
    });
  });
});
