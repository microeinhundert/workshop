import { Effect, Predicate, Schema } from 'effect';
import type { McpSchema } from 'effect/ai';

import { SnapshotCardMetaSchema } from '#src/features/snapshots/model/snapshot-card.ts';

/**
 * Decodes the `_meta` of a tool result as the snapshot card's.
 */
const decodeSnapshotCardMeta = Schema.decodeUnknownEffect(SnapshotCardMetaSchema);

/**
 * The snapshot card a tool result's `_meta` carries; a result without one fails the test loudly.
 */
export const snapshotCardOf = Effect.fn('snapshotCardOf')(function* (result: McpSchema.CallToolResult) {
  if (Predicate.isUndefined(result._meta)) {
    return yield* Effect.die('The tool result carries no _meta');
  }

  const meta = yield* decodeSnapshotCardMeta(result._meta);

  return meta['studio/snapshotCard'];
});
