// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { documentContainer } from '#src/features/views/lib/document-container.ts';

describe('Document container', () => {
  it.effect('is an empty element at the end of the body while the scope lives', () => {
    return Effect.gen(function* () {
      const inside = yield* Effect.scoped(
        Effect.gen(function* () {
          const element = yield* documentContainer;

          return [element.childElementCount === 0, document.body.lastElementChild === element];
        }),
      );

      assert.deepStrictEqual(inside, [true, true]);
    });
  });

  it.effect('leaves the document when the scope closes after a failure', () => {
    return Effect.gen(function* () {
      const before = document.body.childElementCount;

      yield* Effect.scoped(
        Effect.gen(function* () {
          yield* documentContainer;

          return yield* Effect.fail('assertion failed');
        }),
      ).pipe(Effect.ignore);

      assert.strictEqual(document.body.childElementCount, before);
    });
  });
});
