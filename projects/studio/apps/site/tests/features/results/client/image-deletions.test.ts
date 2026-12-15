import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Fiber, Function, Match, Option, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { deleteImages } from '#src/features/results/client/image-deletions.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { endedWithin } from '#tests/helpers/bounded-waits.ts';

/**
 * A deletion that refuses the request `missing`, dies on the request `defective`, never answers the request `stalled`
 * and deletes every other one.
 */
const removing = (generation: GenerationRef) => {
  return Match.value(generation.requestId).pipe(
    Match.when('missing', () => {
      return Effect.fail(
        OperationError.make({
          message: 'Studio could not delete the image',
        }),
      );
    }),
    Match.when('defective', () => {
      return Effect.die('the exit of the deletion cannot be decoded');
    }),
    Match.when('stalled', Function.constant(Effect.never)),
    Match.orElse(Function.constant(Effect.void)),
  );
};

describe('Image deletions', () => {
  it.effect('names the images it could not delete and goes on with the others', () => {
    return Effect.gen(function* () {
      const failed = yield* deleteImages([generationRef('draft', 'first'), generationRef('draft', 'missing'), generationRef('draft', 'third')], removing);

      assert.deepStrictEqual(failed, [ImageKeySchema.make('draft-missing')]);
    });
  });

  it.effect('counts an image whose deletion stalls as one it could not delete, and goes on with the others', () => {
    return Effect.gen(function* () {
      const deleted = yield* Ref.make<readonly string[]>([]);

      /**
       * The deletion of `removing`, which notes each request it deleted.
       */
      const recording = (generation: GenerationRef) => {
        return Effect.andThen(removing(generation), Ref.update(deleted, Array.append(generation.requestId)));
      };

      const fiber = yield* Effect.forkChild(deleteImages([generationRef('draft', 'stalled'), generationRef('draft', 'third')], recording));

      yield* TestClock.adjust(Duration.minutes(2));

      const ended = yield* endedWithin(fiber);
      assert.isTrue(Option.isSome(ended));
      const failed = yield* Fiber.join(fiber);
      const deletedRequests = yield* Ref.get(deleted);

      assert.deepStrictEqual(failed, [ImageKeySchema.make('draft-stalled')]);
      assert.deepStrictEqual(deletedRequests, ['third']);
    });
  });

  it.effect('counts an image whose deletion dies as one it could not delete, and goes on with the others', () => {
    return Effect.gen(function* () {
      const deleted = yield* Ref.make<readonly string[]>([]);

      /**
       * The deletion of `removing`, which notes each request it deleted.
       */
      const recording = (generation: GenerationRef) => {
        return Effect.andThen(removing(generation), Ref.update(deleted, Array.append(generation.requestId)));
      };

      const failed = yield* deleteImages([generationRef('draft', 'defective'), generationRef('draft', 'third')], recording);

      const deletedRequests = yield* Ref.get(deleted);

      assert.deepStrictEqual(failed, [ImageKeySchema.make('draft-defective')]);
      assert.deepStrictEqual(deletedRequests, ['third']);
    });
  });
});
