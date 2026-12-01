import { Option, Schema } from 'effect';

import { type WidgetAppModel, WidgetCard } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { DraftCardMetaSchema } from '#src/features/drafts/model/draft-card.ts';

/**
 * Decodes a tool result's `_meta` as a draft card; the host's data is untrusted, so a result without one shows no card.
 */
const decodeDraftCardMeta = Schema.decodeUnknownOption(DraftCardMetaSchema);

/**
 * The card the tool result the widget holds is shown as, none while the widget holds no result or one that no card
 * shows. A result is tried against each kind of card in turn; the first that decodes it is the card.
 */
export const cardOf = (model: typeof WidgetAppModel.Type) => {
  return Option.flatMap(model.result, ({ _meta }) => {
    return Option.map(decodeDraftCardMeta(_meta), ({ draftCard }) => {
      return WidgetCard.DraftCard({
        card: draftCard,
      });
    });
  });
};
