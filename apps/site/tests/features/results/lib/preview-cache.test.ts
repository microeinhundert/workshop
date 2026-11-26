import { assert, describe, it } from '@effect/vitest';
import { Effect, MutableRef, Option, Result } from 'effect';

import { cachedPreview, type PreviewSlot } from '#src/features/results/lib/preview-cache.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * A preview the renderer answers.
 */
const RENDERED = 'rendered';

/**
 * A slot over one cached text, whose renderer follows the cache protocol and counts its runs.
 */
const slotOver = (cached: MutableRef.MutableRef<Option.Option<string>>, renders: MutableRef.MutableRef<number>): PreviewSlot<string, string, never> => {
  return {
    cached: Effect.sync(() => {
      return MutableRef.get(cached);
    }),
    render: Effect.fnUntraced(function* (isMissing: Operation<boolean>) {
      if (!(yield* isMissing)) {
        return Option.none();
      }

      MutableRef.increment(renders);

      return Option.some(RENDERED);
    }),
    requireStored: (stored) => {
      return Result.fromOption(stored, () => {
        return NotFoundError.make({
          message: 'No preview',
        });
      });
    },
    store: (image) => {
      return Effect.sync(() => {
        MutableRef.set(cached, Option.some(image));
      });
    },
  };
};

describe('Preview cache', () => {
  it.effect('renders and stores a missing preview, then answers what is stored', () => {
    return Effect.gen(function* () {
      const cached = MutableRef.make(Option.none<string>());
      const renders = MutableRef.make(0);

      const preview = yield* cachedPreview(slotOver(cached, renders));

      assert.strictEqual(preview, RENDERED);
      assert.strictEqual(MutableRef.get(renders), 1);
    });
  });

  it.effect('answers a cached preview without rendering', () => {
    return Effect.gen(function* () {
      const cached = MutableRef.make(Option.some('cached'));
      const renders = MutableRef.make(0);

      const preview = yield* cachedPreview(slotOver(cached, renders));

      assert.strictEqual(preview, 'cached');
      assert.strictEqual(MutableRef.get(renders), 0);
    });
  });

  it.effect('fails when the preview it stored is not there to read back', () => {
    return Effect.gen(function* () {
      const cached = MutableRef.make(Option.none<string>());
      const slot = slotOver(cached, MutableRef.make(0));

      const failure = yield* Effect.flip(
        cachedPreview({
          ...slot,
          store: () => {
            return Effect.void;
          },
        }),
      );

      assert.strictEqual(failure._tag, 'NotFoundError');
    });
  });
});
