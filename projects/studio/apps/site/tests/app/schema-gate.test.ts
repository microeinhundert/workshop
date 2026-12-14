import { assert, describe, it } from '@effect/vitest';
import { Deferred, Effect, Fiber, Ref } from 'effect';

import { SchemaGate } from '#src/app/schema-gate.ts';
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
    status: Effect.andThen(
      Ref.update(reads, (count) => {
        return count + 1;
      }),
      status,
    ),
  };

  return {
    migrator,
    reads: Ref.get(reads),
  };
});

describe('Schema gate', () => {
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
      yield* Fiber.join(second);

      assert.strictEqual(yield* reads, 1);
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

      assert.instanceOf(failure, SchemaUpdatingError);
      assert.strictEqual(yield* reads, 2);
    });
  });
});
