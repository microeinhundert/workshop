import { Effect, Predicate, Schema } from 'effect';
import type { McpSchema } from 'effect/ai';

import { ResultCardMetaSchema } from '#src/features/results/model/result-card.ts';

/**
 * Decodes the `_meta` of a tool result as the result card's.
 */
const decodeResultCardMeta = Schema.decodeUnknownEffect(ResultCardMetaSchema);

/**
 * The result card a tool result's `_meta` carries; a result without one fails the test loudly.
 */
export const resultCardOf = Effect.fn('resultCardOf')(function* (result: McpSchema.CallToolResult) {
  if (Predicate.isUndefined(result._meta)) {
    return yield* Effect.die('The tool result carries no _meta');
  }

  const meta = yield* decodeResultCardMeta(result._meta);

  return meta['studio/resultCard'];
});
