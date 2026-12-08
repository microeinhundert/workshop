import { Query } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { BUSY, failedFor, IDLE } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { Effect } from 'effect';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import { DataErasureEvents, DataErasureMessage } from '#src/features/connections/ui/data-erasure/data-erasure-messages.ts';
import { DataErasureNoDeps, EraseAll } from '#src/features/connections/ui/data-erasure/data-erasure.ts';
import { ListFavorites, ListGroups, ListImages } from '#src/features/generations/client/listing-queries.ts';
import { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { ListSnapshotCollections } from '#src/features/snapshots/client/snapshot-collection-queries.ts';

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

  it('refreshes every query that shows what was erased: the connection, generations, favorites and the snapshot choices', () => {
    const erasing = EraseAll.make();

    const invalidated = [
      Query.invalidatesEntry(erasing, ConnectionStatus, {}),
      Query.invalidatesEntry(erasing, ListImages, {}),
      Query.invalidatesEntry(erasing, ListGroups, {}),
      Query.invalidatesEntry(erasing, ListFavorites, {}),
      Query.invalidatesEntry(erasing, ListSnapshotFavorites, {}),
      Query.invalidatesEntry(erasing, ListSnapshotRejections, {}),
      Query.invalidatesEntry(erasing, ListSnapshotCollections, {}),
      Query.invalidatesEntry(erasing, ReadSnapshotPreferences, {}),
    ];

    assert.deepStrictEqual(invalidated, [true, true, true, true, true, true, true, true]);
  });
});
