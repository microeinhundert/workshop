import { assert, describe, it } from '@effect/vitest';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Array, Clock, Deferred, Duration, Effect, Fiber, Layer, MutableRef, Number, Option, Ref, Tuple } from 'effect';

import { ReferencePreviews } from '#src/features/drafts/model/reference-preview.ts';
import { SnapshotFiles } from '#src/features/snapshots/model/snapshot-files.ts';
import { controlledClock } from '#tests/helpers/controlled-clock.ts';
import { detailUnder, lastPage, snapshotToolStudio } from '#tests/helpers/snapshot-tools.ts';

/**
 * The bytes of every file the scripted source reads.
 */
const FILE_BYTES = 1000;

/**
 * How many times the test lets the other fibers run before it asserts what they did not do: enough for every waiting
 * request to reach the point where it blocks.
 */
const SETTLE_YIELDS = 50;

/**
 * Previews that hold the bytes they read until the test opens the gate, as concurrent inspections wait for the codec
 * permit: the gate, a signal that the first file was read, the layers, the bytes held now and the most held at once.
 */
const holdingPreviews = Effect.gen(function* () {
  const gate = yield* Deferred.make<void>();
  const firstRead = yield* Deferred.make<void>();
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
        yield* Deferred.succeed(firstRead, undefined);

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
      render: () => {
        return Deferred.await(gate).pipe(
          Effect.ensuring(Ref.update(held, Number.subtract(FILE_BYTES))),
          Effect.as(
            Option.some({
              data: png(),
              mime: 'image/png',
            }),
          ),
        );
      },
    }),
  );

  return {
    firstRead,
    gate,
    held,
    layer: Layer.merge(reads, previews),
    mostHeld,
  };
});

/**
 * A fixture on the holding previews, with three photographs.
 */
const inspectingFixture = Effect.fnUntraced(function* (replacements: Layer.Layer<never> = Layer.empty) {
  const holding = yield* holdingPreviews;

  const fixture = yield* snapshotToolStudio(
    {
      details: [detailUnder(1, 'cc-by'), detailUnder(2, 'cc-by'), detailUnder(3, 'cc-by')],
      search: () => {
        return lastPage([]);
      },
    },
    Layer.merge(holding.layer, replacements),
  );

  return {
    fixture,
    holding,
  };
});

describe('Reads of snapshot previews', () => {
  it.live('holds the bytes of one preview file at a time while concurrent inspections wait for their turn', () => {
    return Effect.gen(function* () {
      const { fixture, holding } = yield* inspectingFixture();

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

      yield* Deferred.await(holding.firstRead);
      yield* Effect.forEach(
        Array.range(1, SETTLE_YIELDS),
        () => {
          return Effect.yieldNow;
        },
        {
          concurrency: 1,
          discard: true,
        },
      );
      yield* Deferred.succeed(holding.gate, undefined);

      yield* Effect.forEach(inspections, Fiber.join, {
        concurrency: 1,
      });

      const mostHeld = yield* Ref.get(holding.mostHeld);

      assert.strictEqual(mostHeld, FILE_BYTES);
    });
  });

  it.live('frees the line when the inspection that holds it is interrupted', () => {
    return Effect.gen(function* () {
      const { fixture, holding } = yield* inspectingFixture();

      const holder = yield* Effect.forkChild(
        fixture.tool('snapshot_inspect', {
          ids: ['commons:1'],
        }),
      );

      yield* Deferred.await(holding.firstRead);
      yield* Fiber.interrupt(holder);
      yield* Deferred.succeed(holding.gate, undefined);

      const next = yield* fixture.tool('snapshot_inspect', {
        ids: ['commons:2'],
      });

      assert.strictEqual(next.previews.length, 1);
    });
  });

  it.live('fails a preview that waits too long for its turn, naming the snapshot, without reading its file', () => {
    return Effect.gen(function* () {
      const elapsed = MutableRef.make(0);

      const advancing = Layer.succeed(
        Clock.Clock,
        controlledClock({
          now: Effect.sync(() => {
            return MutableRef.get(elapsed);
          }),
          nowUnsafe: () => {
            return MutableRef.get(elapsed);
          },
          sleep: (duration) => {
            return Effect.sync(() => {
              MutableRef.update(elapsed, Number.sum(Duration.toMillis(duration)));
            });
          },
        }),
      );

      const { fixture, holding } = yield* inspectingFixture(advancing);

      yield* Effect.forkChild(
        fixture.tool('snapshot_inspect', {
          ids: ['commons:1'],
        }),
      );

      yield* Deferred.await(holding.firstRead);

      const failure = yield* fixture.toolError('snapshot_inspect', {
        ids: ['commons:2'],
      });

      assert.include(failure.message, 'The preview of snapshot commons:2 could not be prepared');
      const held = yield* Ref.get(holding.held);

      assert.strictEqual(held, FILE_BYTES);
    });
  });

  it.live('fails a preview whose file read outlasts its deadline, naming the snapshot, so its ticket never goes stale', () => {
    return Effect.gen(function* () {
      const elapsed = MutableRef.make(0);

      const advancing = Layer.succeed(
        Clock.Clock,
        controlledClock({
          now: Effect.sync(() => {
            return MutableRef.get(elapsed);
          }),
          nowUnsafe: () => {
            return MutableRef.get(elapsed);
          },
          sleep: (duration) => {
            return Effect.sync(() => {
              MutableRef.update(elapsed, Number.sum(Duration.toMillis(duration)));
            });
          },
        }),
      );

      const stalled = Layer.succeed(
        SnapshotFiles,
        SnapshotFiles.of({
          download: () => {
            return Effect.die('the preview reads the file whole');
          },
          read: () => {
            return Effect.never;
          },
        }),
      );

      const { fixture } = yield* inspectingFixture(Layer.merge(advancing, stalled));

      const failure = yield* fixture.toolError('snapshot_inspect', {
        ids: ['commons:1'],
      });

      assert.include(failure.message, 'The preview of snapshot commons:1 could not be prepared');
    });
  });
});
