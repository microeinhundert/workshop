import type { Html } from '@effect/ui/html';

import { draftCardStatus } from '#src/features/drafts/model/draft-card-status.ts';
import type { DraftCard as DraftCardData } from '#src/features/drafts/model/draft-card.ts';
import { DraftCardCredit } from '#src/features/drafts/ui/draft-card/draft-card-credit.ts';
import { DraftCardDetails } from '#src/features/drafts/ui/draft-card/draft-card-details.ts';
import { DraftCardHeader } from '#src/features/drafts/ui/draft-card/draft-card-header.ts';
import { DraftCardMedia } from '#src/features/drafts/ui/draft-card/draft-card-media.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCard}.
 */
interface DraftCardOptions {
  /**
   * The draft it shows.
   */
  readonly props: {
    readonly card: DraftCardData;
  };
}

/**
 * The card that shows a draft in the chat, in the order it is read: who it waits for and what it still needs or does
 * next, its scene and person thumbnails, its prompt and chosen options and, for a snapshot scene, the attribution and the
 * share-alike warning. It only shows; every change goes through the conversation.
 */
export const DraftCard = <Msg>(h: Html.H<Msg>, options: DraftCardOptions) => {
  const { card } = options.props;

  return h.section
    .attr('aria-label', 'Draft')
    .class(styles.card)
    .children(
      DraftCardHeader(h, {
        props: {
          id: card.id,
          status: draftCardStatus(card),
        },
      }),
      DraftCardMedia(h, options),
      DraftCardDetails(h, options),
      ...DraftCardCredit(h, options),
    );
};
