import { Option, Schema } from 'effect';

import { DraftContentSchema, type WidgetAppModel, WidgetCard } from '#src/app/ui/widget-app/widget-app-messages.ts';

/**
 * Decodes a tool result's structured content as a draft; the host's data is untrusted, so content that is no draft
 * shows no card.
 */
const decodeDraftContent = Schema.decodeUnknownOption(DraftContentSchema);

/**
 * The card the tool result the widget holds is shown as, none while the widget holds no result or one that no card
 * shows. A result is tried against each kind of card in turn; the first that decodes it is the card.
 */
export const cardOf = (model: typeof WidgetAppModel.Type) => {
  return Option.flatMap(model.result, ({ structuredContent }) => {
    return Option.map(decodeDraftContent(structuredContent), ({ id }) => {
      return WidgetCard.DraftCard({
        draftId: id,
      });
    });
  });
};
