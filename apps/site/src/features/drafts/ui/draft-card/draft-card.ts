import type { Html } from '@effect/ui/html';
import { Eyebrow } from '@studio/ui/shared/ui/eyebrow/eyebrow.ts';

import { draftCardStatus } from '#src/features/drafts/model/draft-card-status.ts';
import type { DraftCard as DraftCardData } from '#src/features/drafts/model/draft-card.ts';
import { DraftCardCredit } from '#src/features/drafts/ui/draft-card/draft-card-credit.ts';
import { DraftCardDetails } from '#src/features/drafts/ui/draft-card/draft-card-details.ts';
import { DraftCardMedia } from '#src/features/drafts/ui/draft-card/draft-card-media.ts';
import { DraftCardNeeds } from '#src/features/drafts/ui/draft-card/draft-card-needs.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCard}: the draft it shows, as its `props`.
 */
interface DraftCardOptions {
  readonly props: {
    readonly card: DraftCardData;
  };
}

/**
 * The card that shows a draft in the chat: its scene and person thumbnails, its prompt and chosen options, what it still
 * needs and, for a snapshot scene, the attribution and the share-alike warning. It only shows; every change goes through
 * the conversation.
 */
export const DraftCard = <Msg>(h: Html.H<Msg>, options: DraftCardOptions) => {
  const { card } = options.props;

  return h.section
    .attr('aria-label', 'Draft')
    .class(styles.card)
    .children(
      h.header.class(styles.header).children(Eyebrow(h).children('Draft'), h.p.class(styles.id).children(card.id)),
      DraftCardMedia(h, options),
      DraftCardDetails(h, options),
      DraftCardNeeds(h, {
        props: {
          status: draftCardStatus(card),
        },
      }),
      ...DraftCardCredit(h, options),
    );
};
