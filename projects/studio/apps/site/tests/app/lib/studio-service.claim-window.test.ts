import { assert, layer } from '@effect/vitest';
import { answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Duration, Effect, Exit, Option, Ref, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import { Images, type ImageStore } from '#src/features/drafts/model/image-store.ts';
import { OperationError, type StudioFailure } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { prepared } from '#tests/helpers/application-scenarios.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * An image store that runs another request the first time an image is read, while the reader prepares a submission.
 */
const whilePreparing = Effect.fnUntraced(function* <Requirements>(images: ImageStore, other: Effect.Effect<unknown, StudioFailure, Requirements>) {
  const context = yield* Effect.context<Requirements>();
  const once = yield* other.pipe(Effect.provideContext(context), Effect.cached);

  return Images.of({
    ...images,
    get: (id) => {
      return Effect.andThen(once, images.get(id));
    },
  });
});

layer(applicationLayer, {
  buildPerTest: true,
})('Claiming a draft before the record exists', (it) => {
  it.effect('refuses another request while a submission is between its draft claim and its record', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      const { ports } = yield* ApplicationFixture;
      const second = yield* Ref.make<Exit.Exit<unknown, StudioFailure>>(Exit.void);

      const other = yield* detached((studio) => {
        return studio.generate(generationRef(draft.id, 'request-2'));
      });

      answerNext(ports.generations.claims, (record) => {
        return Effect.gen(function* () {
          const exit = yield* Effect.exit(other);
          yield* Ref.set(second, exit);

          return yield* ports.generations.repository.claim(record);
        });
      });

      yield* app.generate(ref);

      const outcome = yield* Ref.get(second);
      assert.deepStrictEqual(Option.map(Exit.findErrorOption(outcome), Struct.get('_tag')), Option.some('ValidationError'));
      yield* expectSubmissions(1);
    });
  });

  it.effect('accepts a request once a claim without a record is a minute old', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      const { ports } = yield* ApplicationFixture;
      const next = generationRef(draft.id, 'request-2');
      answerNext(ports.generations.claims, () => {
        return Effect.fail(
          OperationError.make({
            message: 'Storage unavailable',
          }),
        );
      });
      yield* Effect.flip(app.generate(ref));

      const early = yield* Effect.flip(app.generate(next));
      yield* TestClock.adjust(Duration.minutes(1));
      yield* app.generate(next);

      assert.strictEqual(early._tag, 'ValidationError');
      yield* expectSubmissions(1);
    });
  });

  it.effect('refuses an individual request while a group claim without a record is a minute old, and accepts it after', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;
      const { ports } = yield* ApplicationFixture;
      const next = generationRef(draft.id, 'request-2');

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

      const early = yield* Effect.flip(app.generate(next));
      yield* TestClock.adjust(Duration.minutes(1));
      yield* app.generate(next);

      assert.strictEqual(early._tag, 'ValidationError');
      yield* expectSubmissions(1);
    });
  });

  it.effect('accepts a generation that overlaps a new group', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      const { ports } = yield* ApplicationFixture;

      const group = yield* detached((studio) => {
        return studio.submitGroup({
          ...generationRef(draft.id, 'group-request'),
          count: 1,
        });
      });

      const images = yield* whilePreparing(ports.images, group);

      yield* app.generate(ref).pipe(Effect.provideService(Images, images));

      yield* expectSubmissions(2);
    });
  });
});
