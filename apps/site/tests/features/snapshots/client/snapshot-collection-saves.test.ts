import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, pipe, Ref, Schema, String } from 'effect';

import { saveCollectionChoice, SnapshotCollectionChoiceSchema, type SnapshotCollectionClient } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';
import { ADA } from '#tests/helpers/snapshot-choice-fixtures.ts';
import { COLLECTIONS_GONE, SUMMER_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';

/**
 * A name of eighty-one characters, longer than a collection's name may be.
 */
const TOO_LONG = pipe('x', String.repeat(81));

/**
 * A client whose every call records its name in the given reference and ends with the failure {@link COLLECTIONS_GONE}.
 */
const failingClient = (calls: Ref.Ref<readonly string[]>): SnapshotCollectionClient => {
  /**
   * The call that records the given name and fails.
   */
  const failing = (name: string) => {
    return () => {
      return Effect.andThen(
        Ref.update(calls, (before) => {
          return [...before, name];
        }),
        Effect.fail(COLLECTIONS_GONE),
      );
    };
  };

  return {
    AddToSnapshotCollection: failing('add'),
    CreateSnapshotCollection: failing('create'),
    DeleteSnapshotCollection: failing('delete'),
    RemoveFromSnapshotCollection: failing('remove'),
    RenameSnapshotCollection: failing('rename'),
  };
};

/**
 * One change of each kind to the collections.
 */
const CHANGES = [
  SnapshotCollectionChoiceSchema.cases.Add.make({
    collectionId: SUMMER_ID,
    snapshot: ADA,
  }),
  SnapshotCollectionChoiceSchema.cases.Create.make({
    name: 'Autumn',
  }),
  SnapshotCollectionChoiceSchema.cases.Delete.make({
    id: SUMMER_ID,
  }),
  SnapshotCollectionChoiceSchema.cases.Remove.make({
    collectionId: SUMMER_ID,
    snapshotId: ADA.id,
  }),
  SnapshotCollectionChoiceSchema.cases.Rename.make({
    id: SUMMER_ID,
    name: 'Long days',
  }),
];

describe('Snapshot collection saves', () => {
  it.effect('call the Worker for the kind of change they carry', () => {
    return Effect.gen(function* () {
      const calls = yield* Ref.make<readonly string[]>([]);

      const failures = yield* Effect.forEach(
        CHANGES,
        (change) => {
          return Effect.flip(saveCollectionChoice(failingClient(calls), change));
        },
        {
          concurrency: 1,
        },
      );

      const called = yield* Ref.get(calls);

      assert.deepStrictEqual(called, ['add', 'create', 'delete', 'remove', 'rename']);
      assert.deepStrictEqual(
        Array.map(failures, (failure) => {
          return failure.message;
        }),
        Array.map(CHANGES, Function.constant('Studio is gone')),
      );
    });
  });

  it.effect('make a collection under a fresh id and the name without the space around it', () => {
    return Effect.gen(function* () {
      const created = yield* Ref.make<
        readonly {
          readonly id: string;
          readonly name: string;
        }[]
      >([]);

      const calls = yield* Ref.make<readonly string[]>([]);

      yield* saveCollectionChoice(
        {
          ...failingClient(calls),
          CreateSnapshotCollection: (naming) => {
            return Effect.as(
              Ref.update(created, (before) => {
                return [...before, naming];
              }),
              {
                id: naming.id,
              },
            );
          },
        },
        SnapshotCollectionChoiceSchema.cases.Create.make({
          name: '  Autumn  ',
        }),
      );

      const made = yield* Ref.get(created);

      assert.deepStrictEqual(
        Array.map(made, (naming) => {
          return [naming.name, Schema.is(SnapshotCollectionIdSchema)(naming.id)];
        }),
        [['Autumn', true]],
      );
    });
  });

  it.effect('fail with a validation failure, before any call, for a name that is empty or too long', () => {
    return Effect.gen(function* () {
      const calls = yield* Ref.make<readonly string[]>([]);

      const empty = yield* Effect.flip(
        saveCollectionChoice(
          failingClient(calls),
          SnapshotCollectionChoiceSchema.cases.Create.make({
            name: '   ',
          }),
        ),
      );

      const tooLong = yield* Effect.flip(
        saveCollectionChoice(
          failingClient(calls),
          SnapshotCollectionChoiceSchema.cases.Rename.make({
            id: SUMMER_ID,
            name: TOO_LONG,
          }),
        ),
      );

      const called = yield* Ref.get(calls);

      assert.deepStrictEqual([empty._tag, tooLong._tag], ['ValidationError', 'ValidationError']);
      assert.strictEqual(empty.message, 'Name the collection in 1 to 80 characters');
      assert.deepStrictEqual(called, []);
    });
  });
});
