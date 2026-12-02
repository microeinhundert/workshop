import { flow, type Schema } from 'effect';

import { encodeJsonWith, encodeWith, presentingWith } from '#src/app/mcp/content-tool.ts';
import type { ResultCardedView } from '#src/app/views/result-card-view.ts';
import { ResultCardMetaSchema } from '#src/features/results/model/result-card.ts';

/**
 * What a result card shows, as the `_meta` of the tool result: it reaches the widget alone, never the model.
 */
const resultCardMeta = flow((carded: ResultCardedView<unknown>) => {
  return {
    'studio/resultCard': carded.card,
  };
}, presentingWith(ResultCardMetaSchema));

/**
 * The outputs of a tool that answers generations the widget shows as a card: the structured content and the text
 * summary are the tool's view alone, as they are for a tool without a card, and the card, with its previews, travels in
 * `_meta`.
 */
export const resultCardOutputs = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  return {
    meta: resultCardMeta,
    structured: flow((carded: ResultCardedView<Type>) => {
      return carded.view;
    }, encodeWith(schema)),
    summary: flow((carded: ResultCardedView<Type>) => {
      return carded.view;
    }, encodeJsonWith(schema)),
  };
};
