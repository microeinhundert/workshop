import { flow, type Schema } from 'effect';

import { encodeJsonWith, encodeWith, presentingWith } from '#src/app/mcp/content-tool.ts';
import type { CardedView } from '#src/app/views/draft-card-view.ts';
import { DraftCardMetaSchema } from '#src/features/drafts/model/draft-card.ts';

/**
 * What a draft card shows, as the `_meta` of the tool result: it reaches the widget alone, never the model.
 */
export const draftCardMeta = flow((carded: CardedView<unknown>) => {
  return {
    draftCard: carded.card,
  };
}, presentingWith(DraftCardMetaSchema));

/**
 * The outputs of a tool that answers a draft the widget shows as a card: the structured content and the text summary
 * are the draft's view alone, as they are for a tool without a card, and the card, with its thumbnails, travels in
 * `_meta`.
 */
export const draftCardOutputs = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  return {
    meta: draftCardMeta,
    structured: flow((carded: CardedView<Type>) => {
      return carded.view;
    }, encodeWith(schema)),
    summary: flow((carded: CardedView<Type>) => {
      return carded.view;
    }, encodeJsonWith(schema)),
  };
};
