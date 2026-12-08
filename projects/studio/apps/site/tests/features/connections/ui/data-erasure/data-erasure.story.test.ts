import { Query } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { BUSY, failedFor, IDLE } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { Array, Effect } from 'effect';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import { DataErasureEvents, DataErasureMessage } from '#src/features/connections/ui/data-erasure/data-erasure-messages.ts';
import { DataErasureNoDeps, EraseAll } from '#src/features/connections/ui/data-erasure/data-erasure.ts';
import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { ListFavorites, ListGroups, ListImages } from '#src/features/generations/client/listing-queries.ts';
import { GenerationProgress, GroupProgress } from '#src/features/generations/client/progress-queries.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { ListSnapshotCollectionMembers, ListSnapshotCollections, ListSnapshotMemberships } from '#src/features/snapshots/client/snapshot-collection-queries.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

describe('Data erasure', () => {
  it.effect('asks first and erases only once confirmed, then closes and tells the page', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(DataErasureNoDeps, {});

      story.send(DataErasureMessage.ClickedErase());
      assert.isTrue(story.model.isAsking);

      story.send(DataErasureMessage.ClickedConfirmErase()).expectExact(EraseAll.make()).resolve(EraseAll, DataErasureMessage.SucceededEraseAll()).emitted(DataErasureEvents.Erased());

      assert.deepStrictEqual([story.model.isAsking, story.model.progress], [false, IDLE]);
    });
  });

  it.effect('keeps the data when the user keeps it, and runs nothing', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(DataErasureNoDeps, {});

      story.send(DataErasureMessage.ClickedErase()).send(DataErasureMessage.KeptData());

      assert.deepStrictEqual([story.model.isAsking, story.model.progress], [false, IDLE]);
    });
  });

  it.effect('ignores a second confirm and a close while the erasure runs', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(DataErasureNoDeps, {});

      story.send(DataErasureMessage.ClickedErase()).send(DataErasureMessage.ClickedConfirmErase()).expectExact(EraseAll.make());
      story.send(DataErasureMessage.ClickedConfirmErase()).send(DataErasureMessage.KeptData());

      assert.deepStrictEqual([story.model.isAsking, story.model.progress], [true, BUSY]);

      story.resolve(EraseAll, DataErasureMessage.SucceededEraseAll()).emitted(DataErasureEvents.Erased());

      assert.deepStrictEqual([story.model.isAsking, story.model.progress], [false, IDLE]);
    });
  });

  it.effect('keeps the dialog open with the failure when the erasure fails, and can retry', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(DataErasureNoDeps, {});

      story
        .send(DataErasureMessage.ClickedErase())
        .send(DataErasureMessage.ClickedConfirmErase())
        .resolve(
          EraseAll,
          DataErasureMessage.FailedEraseAll({
            message: 'A generation may still be running.',
          }),
        );

      assert.deepStrictEqual([story.model.isAsking, story.model.progress], [true, failedFor('A generation may still be running.')]);

      story.send(DataErasureMessage.ClickedConfirmErase()).expectExact(EraseAll.make()).resolve(EraseAll, DataErasureMessage.SucceededEraseAll()).emitted(DataErasureEvents.Erased());
    });
  });

  it('refreshes all 14 queries that show the user’s stored data', () => {
    const erasing = EraseAll.make();
    const ref = generationRef('draft', 'request');

    const collection = {
      id: SnapshotCollectionIdSchema.make('trips'),
    };

    const invalidated = [
      Query.invalidatesEntry(erasing, ConnectionStatus, {}),
      Query.invalidatesEntry(erasing, ListImages, {}),
      Query.invalidatesEntry(erasing, ListGroups, {}),
      Query.invalidatesEntry(erasing, ListFavorites, {}),
      Query.invalidatesEntry(erasing, GroupStatus, ref),
      Query.invalidatesEntry(erasing, GroupProgress, ref),
      Query.invalidatesEntry(erasing, GenerationProgress, ref),
      Query.invalidatesEntry(erasing, ResultInfo, ref),
      Query.invalidatesEntry(erasing, ListSnapshotFavorites, {}),
      Query.invalidatesEntry(erasing, ListSnapshotRejections, {}),
      Query.invalidatesEntry(erasing, ReadSnapshotPreferences, {}),
      Query.invalidatesEntry(erasing, ListSnapshotCollections, {}),
      Query.invalidatesEntry(erasing, ListSnapshotCollectionMembers, collection),
      Query.invalidatesEntry(erasing, ListSnapshotMemberships, {
        snapshotId: SnapshotIdSchema.make('commons:1'),
      }),
    ];

    assert.deepStrictEqual(invalidated, Array.replicate(true, 14));
  });
});
