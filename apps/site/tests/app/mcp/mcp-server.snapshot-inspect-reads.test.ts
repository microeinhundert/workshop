import { assert, describe, it } from '@effect/vitest';
import { png } from '@studio/test-kit/features/images/lib/png-images.ts';
import { Deferred, Duration, Effect, Fiber, Layer, Number, Ref, Tuple } from 'effect';

import { ReferencePreviews } from '#src/features/drafts/model/reference-preview.ts';
import { SnapshotFiles } from '#src/features/snapshots/model/snapshot-files.ts';
import { detailUnder, lastPage, snapshotToolStudio } from '#tests/helpers/snapshot-tools.ts';

/**
 * The bytes of every file the scripted source reads.
 */
const FILE_BYTES = 1000;

/**
 * Previews that hold the bytes they read until the test opens the gate, as concurrent inspections wait for the codec
 * permit: the gate, the layers and the most bytes that were held at once.
 */
const holdingPreviews = Effect.gen(function* () {
  const gate = yield* Deferred.make<void>();
  const held = yield* Ref.make(0);
  const mostHeld = yield* Ref.make(0);

  const reads = Layer.succeed(
    SnapshotFiles,
    SnapshotFiles.of({
      download: () => {
        return Effect.die('the preview reads the file whole');
      },
      read: Effect.fnUntraced(function* () {
        const bytes = yield* Ref.updateAndGet(held, Number.sum(FILE_BYTES));

        yield* Ref.update(mostHeld, Number.max(bytes));

        return {
          data: new Uint8Array(FILE_BYTES),
          mediaType: Tuple.get(Tuple.make('image/png'), 0),
        };
      }),
    }),
  );

  const previews = Layer.succeed(
    ReferencePreviews,
    ReferencePreviews.of({
      render: Effect.fnUntraced(function* () {
        yield* Deferred.await(gate);
        yield* Ref.update(held, Number.subtract(FILE_BYTES));

        return {
          data: png(),
          mime: 'image/png',
        };
      }),
    }),
  );

  return {
    gate,
    layer: Layer.merge(reads, previews),
    mostHeld,
  };
});

describe('Reads of snapshot previews', () => {
  it.live('holds the bytes of one preview file at a time while concurrent inspections wait for their turn', () => {
    return Effect.gen(function* () {
      const holding = yield* holdingPreviews;

      const fixture = yield* snapshotToolStudio(
        {
          details: [detailUnder(1, 'cc-by'), detailUnder(2, 'cc-by'), detailUnder(3, 'cc-by')],
          search: () => {
            return lastPage([]);
          },
        },
        holding.layer,
      );

      const inspections = yield* Effect.forEach(
        ['commons:1', 'commons:2', 'commons:3'],
        (id) => {
          return Effect.forkChild(
            fixture.tool('snapshot_inspect', {
              ids: [id],
            }),
          );
        },
        {
          concurrency: 1,
        },
      );

      yield* Effect.sleep(Duration.millis(100));
      yield* Deferred.succeed(holding.gate, undefined);

      yield* Effect.forEach(inspections, Fiber.join, {
        concurrency: 1,
      });

      const mostHeld = yield* Ref.get(holding.mostHeld);

      assert.strictEqual(mostHeld, FILE_BYTES);
    });
  });
});
