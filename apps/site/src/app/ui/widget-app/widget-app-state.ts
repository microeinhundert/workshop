import { Option, Schema } from 'effect';

import { DraftContentSchema, type WidgetAppModel, WidgetCard } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { ResultCardMetaSchema } from '#src/features/results/model/result-card.ts';
import type { ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';

/**
 * Decodes a tool result's structured content as a draft; the host's data is untrusted, so content that is no draft
 * shows no card.
 */
const decodeDraftContent = Schema.decodeUnknownOption(DraftContentSchema);

/**
 * Decodes a tool result's `_meta` as the result card's.
 */
const decodeResultCardMeta = Schema.decodeUnknownOption(ResultCardMetaSchema);

/**
 * The draft card of a tool result, none unless its structured content is a draft.
 */
const draftCardOf = ({ structuredContent }: typeof ToolResultSchema.Type) => {
  return Option.map(decodeDraftContent(structuredContent), ({ id }) => {
    return WidgetCard.DraftCard({
      draftId: id,
    });
  });
};

/**
 * The result card of a tool result, none unless its `_meta` carries the card.
 */
const resultCardOf = ({ _meta }: typeof ToolResultSchema.Type) => {
  return Option.map(decodeResultCardMeta(_meta), (meta) => {
    return WidgetCard.ResultCard({
      card: meta['studio/resultCard'],
    });
  });
};

/**
 * The card the tool result the widget holds is shown as, none while the widget holds no result or one that no card
 * shows. A result is tried against each kind of card in turn; the first that decodes it is the card.
 */
export const cardOf = (model: typeof WidgetAppModel.Type) => {
  return Option.flatMap(model.result, (result) => {
    return Option.orElse(draftCardOf(result), () => {
      return resultCardOf(result);
    });
  });
};
