import { flow } from 'effect';

import { encodeJsonWith, encodeWith, presentingWith } from '#src/app/mcp/content-tool.ts';
import { SnapshotCardMetaSchema, type SnapshotCardSchema, snapshotCardSummary, SnapshotCardSummarySchema } from '#src/features/snapshots/model/snapshot-card.ts';

/**
 * What a snapshot card shows, as the `_meta` of the tool result: it reaches the widget alone, never the model.
 */
const snapshotCardMeta = flow((card: typeof SnapshotCardSchema.Type) => {
  return {
    'studio/snapshotCard': card,
  };
}, presentingWith(SnapshotCardMetaSchema));

/**
 * The outputs of a tool that shows snapshots as a card: the structured content and the text summary say which
 * snapshots the person sees, without their pixels, and the card, with its thumbnails, travels in `_meta`.
 */
export const snapshotCardOutputs = {
  meta: snapshotCardMeta,
  structured: flow(snapshotCardSummary, encodeWith(SnapshotCardSummarySchema)),
  summary: flow(snapshotCardSummary, encodeJsonWith(SnapshotCardSummarySchema)),
};
