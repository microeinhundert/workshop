import { Command } from '@effect/ui';
import type { SnapshotId } from '@microeinhundert/studio-image-search';
import { Clipboard } from '@microeinhundert/studio-ui';
import { Effect, Function } from 'effect';

import { CHOICE_SAVE, pressedRejection, REJECTION_TIME_READ, saveChoice, type SnapshotChoice, type SnapshotChoiceClient } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import { RETRY_SNAPSHOT_LIST } from '#src/features/snapshots/client/snapshot-retry.ts';
import { SnapshotChoiceRequestSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import { SnapshotsPageMessage } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { settledChoice } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';

/**
 * Puts a snapshot's ID on the clipboard and answers with the page's message for whether it worked: a refused write is
 * no failure of the page, it asks the person to copy the ID by hand.
 */
export const copiedId = (clipboard: Pick<Clipboard['Service'], 'writeText'>, id: SnapshotId) => {
  return clipboard.writeText(id).pipe(Effect.as(SnapshotsPageMessage.SucceededCopySnapshotId()), Effect.catchTag('ClipboardRefused', Function.constant(Effect.succeed(SnapshotsPageMessage.FailedCopySnapshotId()))));
};

/**
 * The copy of a snapshot's ID through the Studio's clipboard, the body of the page's `CopySnapshotId` command.
 */
export const copyingSnapshotId = Clipboard.use((clipboard) => {
  return Effect.succeed(({ id }: { readonly id: SnapshotId }) => {
    return copiedId(clipboard, id);
  });
});

/**
 * Puts a snapshot's ID, exactly as it is, on the clipboard, and answers with whether it worked. It reaches the
 * clipboard through the `Clipboard` service, which the entry provides, so a test answers it with a layer of its own.
 * A refused write is no page failure: it answers `FailedCopySnapshotId`, and the page tells the person to copy by hand.
 */
export class CopySnapshotId extends Command.Service<CopySnapshotId>()('@microeinhundert/studio-site/pages/snapshots/snapshots-page/snapshots-page-commands/CopySnapshotId', {
  args: SnapshotChoiceRequestSchema,
  success: SnapshotsPageMessage,
}) {
  /**
   * The command answered by the Studio's clipboard.
   */
  static readonly layer = this.toLayer(copyingSnapshotId);
}

/**
 * Loads the query of the list the page shows again, for the "Try again" of a failed list: it does nothing itself, and
 * its run marks every entry of the list's query stale, which refetches each watched one.
 */
export class RetrySnapshotList extends Command.Service<RetrySnapshotList>()('@microeinhundert/studio-site/pages/snapshots/snapshots-page/snapshots-page-commands/RetrySnapshotList', RETRY_SNAPSHOT_LIST) {
  /**
   * The command, which needs nothing: its invalidation does the work.
   */
  static readonly layer = this.toLayer(Function.constant(Effect.void));
}

/**
 * Reads the time of a press of the reject key or button by the browser's clock (`pressedRejection`), the time the
 * rejection it saves carries, so the Worker keeps the later press of this rejection and the root's undo. Its runs queue
 * per snapshot.
 */
export const ReadRejectionTime = Command.make('@microeinhundert/studio-site/pages/snapshots/snapshots-page/snapshots-page-commands/ReadRejectionTime', REJECTION_TIME_READ, (press) => {
  return Effect.map(pressedRejection(press), SnapshotsPageMessage.CompletedReadRejectionTime);
});

/**
 * The save of a choice through the Studio RPC client, answered with the page's message.
 */
export const savingChoice = (client: SnapshotChoiceClient) => {
  return ({ choice }: { readonly choice: SnapshotChoice }) => {
    return saveChoice(client, choice).pipe(settledChoice(choice));
  };
};

/**
 * Saves what a person chose of a snapshot or of the search, declared as every save of a choice is (`CHOICE_SAVE`), and
 * answers with the page's own message, a failure included: the page shows a failed favorite, rejection or defaults as a
 * toast and a failed rating in its assessment.
 */
export class SaveSnapshotChoice extends Command.Service<SaveSnapshotChoice>()('@microeinhundert/studio-site/pages/snapshots/snapshots-page/snapshots-page-commands/SaveSnapshotChoice', {
  ...CHOICE_SAVE,
  success: SnapshotsPageMessage,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(StudioRpcClient.useSync(savingChoice));
}
