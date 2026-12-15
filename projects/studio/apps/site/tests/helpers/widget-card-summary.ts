import { Array, Option } from 'effect';

import { WidgetCard } from '#src/app/ui/widget-app/widget-app-messages.ts';

/**
 * What a test reads of the card a widget shows: its kind, and what tells it from another of its kind (a draft card's
 * draft, the statuses of a result card's images), so an assertion states the expected card as a literal.
 */
export const cardSummary = (card: Option.Option<typeof WidgetCard.Type>) => {
  return Option.map(
    card,
    WidgetCard.match({
      DraftCard: ({ card: draft }) => {
        return {
          draftId: draft.id,
          tag: 'DraftCard',
        };
      },
      ResultCard: ({ card: result }) => {
        return {
          statuses: Array.map(result.images, ({ status }) => {
            return status;
          }),
          tag: 'ResultCard',
        };
      },
      SnapshotCard: () => {
        return {
          tag: 'SnapshotCard',
        };
      },
    }),
  );
};
