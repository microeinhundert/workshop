import { assert, describe, it } from '@effect/vitest';
import { Array, Deferred, Duration, Effect, Exit, Fiber, Number, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { READ_CHECK_INTERVAL, READ_TIMEOUT, SchemaGate } from '#src/app/schema-gate.ts';
import type { MigrationStatus, SchemaMigrator } from '#src/shared/model/schema-migrations.ts';
import { OperationError, SchemaUpdatingError } from '#src/shared/model/studio-failures.ts';

/**
 * A schema that matches the code.
 */
const CURRENT: MigrationStatus = {
  applied: [],
  pending: [],
};

/**
 * A migrator that counts how often its status is read and answers each read with the given effect.
 */
const countingMigrator = Effect.fnUntraced(function* (status: SchemaMigrator['status']) {
  const reads = yield* Ref.make(0);

  const migrator: SchemaMigrator = {
    migrate: Effect.succeed(CURRENT),
    status: Effect.andThen(Ref.update(reads, Number.increment), status),
  };

  return {
    migrator,
    reads: Ref.get(reads),
  };
});

describe('Schema gate', () => {
  it.effect('fails each of two requests as updating after the timeout of its own read of a schema that never answers', () => {
    return Effect.gen(function* () {
      const gate = yield* SchemaGate.make;
      const { migrator, reads } = yield* countingMigrator(Effect.never);

      const leader = yield* Effect.forkChild(Effect.flip(gate(migrator)), {
        startImmediately: true,
      });

      const waiter = yield* Effect.forkChild(Effect.flip(gate(migrator)), {
        startImmediately: true,
      });

      yield* TestClock.adjust(READ_TIMEOUT);
      const leaderFailure = yield* Fiber.join(leader);
      yield* TestClock.adjust(READ_TIMEOUT);
      const waiterFailure = yield* Fiber.join(waiter);
      const count = yield* reads;

      assert.instanceOf(leaderFailure, SchemaUpdatingError);
      assert.instanceOf(waiterFailure, SchemaUpdatingError);
      assert.strictEqual(count, 2);
    });
  });

  it.effect('gives a request queued behind a read that timed out its own full read, and admits the one queued behind both', () => {
    return Effect.gen(function* () {
      const gate = yield* SchemaGate.make;
      const requested = yield* Ref.make(0);

      const { migrator } = yield* countingMigrator(
        Effect.flatMap(Ref.getAndUpdate(requested, Number.increment), (earlier) => {
          if (earlier === 0) {
            return Effect.never;
          }

          return Effect.delay(Effect.succeed(CURRENT), Duration.subtract(READ_TIMEOUT, READ_CHECK_INTERVAL));
        }),
      );

      const requests = yield* Effect.forEach(
        Array.range(1, 3),
        () => {
          return Effect.forkChild(Effect.exit(gate(migrator)), {
            startImmediately: true,
          });
        },
        {
          concurrency: 1,
        },
      );

      yield* TestClock.adjust(Duration.times(READ_TIMEOUT, 3));
      const exits = yield* Fiber.joinAll(requests);

      assert.deepStrictEqual(Array.map(exits, Exit.isSuccess), [false, true, true]);
    });
  });

  it.effect('admits a request whose read of the schema answers ten seconds after it began, as a cold isolate does', () => {
    return Effect.gen(function* () {
      const gate = yield* SchemaGate.make;
      const { migrator } = yield* countingMigrator(Effect.delay(Effect.succeed(CURRENT), Duration.seconds(10)));

      const request = yield* Effect.forkChild(gate(migrator), {
        startImmediately: true,
      });

      yield* TestClock.adjust(Duration.seconds(10));

      yield* Fiber.join(request);
    });
  });

  it.effect('reads the schema once for requests that arrive while it is being read', () => {
    return Effect.gen(function* () {
      const gate = yield* SchemaGate.make;
      const answer = yield* Deferred.make<MigrationStatus>();
      const { migrator, reads } = yield* countingMigrator(Deferred.await(answer));

      const first = yield* Effect.forkChild(gate(migrator), {
        startImmediately: true,
      });

      const second = yield* Effect.forkChild(gate(migrator), {
        startImmediately: true,
      });

      yield* Deferred.succeed(answer, CURRENT);
      yield* Fiber.join(first);
      yield* TestClock.adjust(READ_CHECK_INTERVAL);
      yield* Fiber.join(second);

      const count = yield* reads;

      assert.strictEqual(count, 1);
    });
  });

  it.effect('reads the schema again after a read that failed', () => {
    return Effect.gen(function* () {
      const gate = yield* SchemaGate.make;
      const isBroken = yield* Ref.make(true);

      const { migrator, reads } = yield* countingMigrator(
        Effect.flatMap(Ref.getAndSet(isBroken, false), (isFailing) => {
          if (isFailing) {
            return Effect.fail(
              OperationError.make({
                message: 'Studio could not complete this operation',
              }),
            );
          }

          return Effect.succeed(CURRENT);
        }),
      );

      const failure = yield* Effect.flip(gate(migrator));
      yield* gate(migrator);
      yield* gate(migrator);

      const count = yield* reads;

      assert.instanceOf(failure, SchemaUpdatingError);
      assert.strictEqual(count, 2);
    });
  });
});
