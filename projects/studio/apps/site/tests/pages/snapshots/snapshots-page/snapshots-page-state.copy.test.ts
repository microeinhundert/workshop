import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { answerNext, recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect } from 'effect';

import { SnapshotsPageMessage } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { copiedId } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { refusedClipboardWrite, scriptedClipboardWrite } from '#tests/helpers/clipboard-fixture.ts';

/**
 * The snapshot whose ID is copied.
 */
const ID = SnapshotIdSchema.make('commons:2');

describe('Snapshots page state, copying an ID', () => {
  it.effect('writes the ID exactly and answers that it worked', () => {
    return Effect.gen(function* () {
      const writes = scriptedClipboardWrite();

      const message = yield* copiedId(
        {
          writeText: writes.run,
        },
        ID,
      );

      assert.deepStrictEqual(message, SnapshotsPageMessage.SucceededCopySnapshotId());
      assert.deepStrictEqual(recordedCalls(writes), [['commons:2']]);
    });
  });

  it.effect('answers that the copy failed when the browser refuses the write, so the person copies the ID by hand', () => {
    return Effect.gen(function* () {
      const writes = scriptedClipboardWrite();

      answerNext(writes, refusedClipboardWrite);

      const message = yield* copiedId(
        {
          writeText: writes.run,
        },
        ID,
      );

      assert.deepStrictEqual(message, SnapshotsPageMessage.FailedCopySnapshotId());
    });
  });
});
