import type { Html } from '@effect/ui/html';
import { Option } from 'effect';

import { WidgetAppLoading } from '#src/app/ui/widget-app/widget-app-loading.ts';
import { WidgetCard } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { DraftCard } from '#src/features/drafts/ui/draft-card/draft-card.ts';
import { ResultCard } from '#src/features/results/ui/result-card/result-card.ts';
import { SnapshotCard } from '#src/features/snapshots/ui/snapshot-card/snapshot-card.ts';

/**
 * Options of {@link WidgetAppCard}.
 */
interface WidgetAppCardOptions<Msg> {
  /**
   * The message that asks the host to open a link.
   */
  readonly onOpenLink: (url: string) => Msg;
  /**
   * The card to draw, if the widget holds a result a card shows.
   */
  readonly props: Option.Option<typeof WidgetCard.Type>;
}

/**
 * The card of the widget: the one its tool result is shown as, or a shimmering stand-in of a card while the host has sent none. A new
 * kind of card is a member of `WidgetCard`, and its case here.
 */
export const WidgetAppCard = <Msg>(h: Html.H<Msg>, options: WidgetAppCardOptions<Msg>) => {
  return Option.match(options.props, {
    onNone: () => {
      return WidgetAppLoading(h);
    },
    onSome: (card) => {
      return WidgetCard.match(card, {
        DraftCard: (draft) => {
          return DraftCard(h, {
            props: {
              card: draft.card,
            },
          });
        },
        ResultCard: ({ card: resultCard }) => {
          return ResultCard(h, {
            onOpenLink: options.onOpenLink,
            props: resultCard,
          });
        },
        SnapshotCard: ({ card: snapshotCard }) => {
          return SnapshotCard(h, {
            props: snapshotCard,
          });
        },
      });
    },
  });
};
