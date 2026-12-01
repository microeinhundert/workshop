import type { Html } from '@effect/ui/html';
import { Option } from 'effect';

import { WidgetCard } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { DraftCard } from '#src/features/drafts/ui/draft-card/draft-card.ts';
import { ResultCard } from '#src/features/results/ui/result-card/result-card.ts';

import styles from '#src/app/ui/widget-app/widget-app.module.css';

/**
 * Options of {@link WidgetAppCard}: the card to draw, if the widget holds a result a card shows, as its `props`, and the
 * message that asks the host to open a link.
 */
interface WidgetAppCardOptions<Msg> {
  readonly onOpenLink: (origin: string, url: string) => Msg;
  readonly props: Option.Option<typeof WidgetCard.Type>;
}

/**
 * The card of the widget: the one its tool result is shown as, or a status line while the host has sent none. A new
 * kind of card is a member of `WidgetCard`, and its case here.
 */
export const WidgetAppCard = <Msg>(h: Html.H<Msg>, options: WidgetAppCardOptions<Msg>) => {
  return Option.match(options.props, {
    onNone: () => {
      return h.p.attr('role', 'status').class(styles.waiting).children('Waiting for the Studio…');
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
            onOpenLink: (url) => {
              return options.onOpenLink(resultCard.origin, url);
            },
            props: resultCard,
          });
        },
      });
    },
  });
};
