import { Query } from '@effect/ui';
import { assert, describe, it } from '@effect/vitest';
import { Array, type DateTime, Effect, Function, Ref, Struct } from 'effect';

import { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { CHOICE_SAVE, saveChoice, SnapshotChoiceSchema } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import { DEFAULT_SNAPSHOT_PREFERENCES } from '#src/features/snapshots/model/snapshot-choices.ts';
import { SNAPSHOT_FAVORITES_TAG, SNAPSHOT_PREFERENCES_TAG, SNAPSHOT_REJECTIONS_TAG } from '#src/shared/client/rpc/query-tags.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { ADA, ADA_ASSESSMENT, ADA_FAVORITE, ADA_REJECTION, ADA_SAVED, ADA_UNFAVORITE, BEN, BEN_SAVED } from '#tests/helpers/snapshot-choice-fixtures.ts';

/**
 * The failure every save of the fake client ends with.
 */
const GONE = NotFoundError.make({
  message: 'Studio is gone',
});

/**
 * A client whose every call ends with {@link GONE}.
 */
const FAILING_CLIENT = {
  AssessSnapshot: () => {
    return Effect.fail(GONE);
  },
  FavoriteSnapshot: () => {
    return Effect.fail(GONE);
  },
  SaveSnapshotPreferences: () => {
    return Effect.fail(GONE);
  },
  SetSnapshotRejection: () => {
    return Effect.fail(GONE);
  },
  UnfavoriteSnapshot: () => {
    return Effect.fail(GONE);
  },
};

/**
 * Every kind of choice, for the saves that all of them share.
 */
const CHOICES = [
  ADA_FAVORITE,
  ADA_UNFAVORITE,
  ADA_REJECTION,
  SnapshotChoiceSchema.cases.Defaults.make(DEFAULT_SNAPSHOT_PREFERENCES),
  SnapshotChoiceSchema.cases.Assessment.make({
    id: ADA.id,
    notes: '',
  }),
];

describe('Snapshot choice saves', () => {
  it.effect('end with the failure of the client, whatever the choice', () => {
    return Effect.gen(function* () {
      const failures = yield* Effect.forEach(
        CHOICES,
        (choice) => {
          return Effect.flip(saveChoice(FAILING_CLIENT, choice));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(failures, (failure) => {
          return failure.message;
        }),
        Array.map(CHOICES, Function.constant('Studio is gone')),
      );
    });
  });

  it.effect('carry the time of the press a rejection starts at', () => {
    return Effect.gen(function* () {
      const calls = yield* Ref.make<readonly DateTime.Utc[]>([]);

      yield* saveChoice(
        {
          ...FAILING_CLIENT,
          SetSnapshotRejection: (choice) => {
            return Effect.as(
              Ref.update(calls, (times) => {
                return [...times, choice.chosenAt];
              }),
              Struct.pick(choice, ['id', 'isRejected']),
            );
          },
        },
        ADA_REJECTION,
      );

      const times = yield* Ref.get(calls);

      assert.lengthOf(times, 1);
    });
  });

  it('refresh the queries a choice shows once its run ends', () => {
    const tags = Array.map(CHOICES, (choice) => {
      return CHOICE_SAVE.invalidates({
        choice,
      });
    });

    assert.deepStrictEqual(tags, [[SNAPSHOT_FAVORITES_TAG], [SNAPSHOT_FAVORITES_TAG], [SNAPSHOT_REJECTIONS_TAG], [SNAPSHOT_PREFERENCES_TAG], [SNAPSHOT_FAVORITES_TAG]]);
  });

  it('take a removed favorite out of the favorites from the moment the run is issued, and leave a new one to the refetch', () => {
    const shown = Query.applyPatches(
      CHOICE_SAVE.optimistic({
        choice: ADA_UNFAVORITE,
      }),
      ListSnapshotFavorites,
      {},
      {
        favorites: [BEN_SAVED, ADA_SAVED],
      },
    );

    assert.deepStrictEqual(
      Array.map(shown.favorites, (favorite) => {
        return favorite.snapshot.id;
      }),
      [BEN.id],
    );
    assert.deepStrictEqual(
      CHOICE_SAVE.optimistic({
        choice: ADA_FAVORITE,
      }),
      [],
    );
  });

  it('show a rejected snapshot once, at the front, and a snapshot whose rejection is taken back no more', () => {
    const undo = SnapshotChoiceSchema.cases.Rejection.make({
      id: ADA.id,
      isRejected: false,
    });

    const rejected = Query.applyPatches(
      CHOICE_SAVE.optimistic({
        choice: ADA_REJECTION,
      }),
      ListSnapshotRejections,
      {},
      {
        ids: [BEN.id, ADA.id],
      },
    );

    const undone = Query.applyPatches(
      CHOICE_SAVE.optimistic({
        choice: undo,
      }),
      ListSnapshotRejections,
      {},
      {
        ids: [BEN.id, ADA.id],
      },
    );

    assert.deepStrictEqual([rejected.ids, undone.ids], [[ADA.id, BEN.id], [BEN.id]]);
  });

  it('show the saved defaults from the moment the run is issued', () => {
    const noncommercial = SnapshotChoiceSchema.cases.Defaults.make({
      ...DEFAULT_SNAPSHOT_PREFERENCES,
      licenceMode: 'noncommercial',
    });

    const shown = Query.applyPatches(
      CHOICE_SAVE.optimistic({
        choice: noncommercial,
      }),
      ReadSnapshotPreferences,
      {},
      DEFAULT_SNAPSHOT_PREFERENCES,
    );

    assert.strictEqual(shown.licenceMode, 'noncommercial');
  });

  it('show nothing of a rating before it is saved', () => {
    assert.deepStrictEqual(
      CHOICE_SAVE.optimistic({
        choice: ADA_ASSESSMENT,
      }),
      [],
    );
  });
});
