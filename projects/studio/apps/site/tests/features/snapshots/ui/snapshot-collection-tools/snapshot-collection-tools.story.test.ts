import { Story } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { SnapshotCollectionToolsEvents, SnapshotCollectionToolsMessage } from '#src/features/snapshots/ui/snapshot-collection-tools/snapshot-collection-tools-messages.ts';
import { SnapshotCollectionTools } from '#src/features/snapshots/ui/snapshot-collection-tools/snapshot-collection-tools.ts';
import { SUMMER, SUMMER_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';

describe('Snapshot collection tools story', () => {
  it.effect('asks the page to delete the collection once for a dialog confirmed twice', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(SnapshotCollectionTools, {
        collection: SUMMER,
      });

      story
        .send(SnapshotCollectionToolsMessage.ClickedDelete())
        .send(SnapshotCollectionToolsMessage.ClickedConfirmDelete())
        .emitted(
          SnapshotCollectionToolsEvents.RequestedCollection({
            change: SnapshotCollectionChoiceSchema.cases.Delete.make({
              id: SUMMER_ID,
            }),
          }),
        )
        .send(SnapshotCollectionToolsMessage.ClickedConfirmDelete())
        .expectNone();
    });
  });
});
