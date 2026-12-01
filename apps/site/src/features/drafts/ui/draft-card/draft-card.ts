import type { Html } from '@effect/ui/html';

import type { DraftId } from '#src/shared/model/identifiers.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCard}: the draft it shows, as its `props`.
 */
interface DraftCardOptions {
  readonly props: {
    readonly draftId: DraftId;
  };
}

/**
 * The card that shows a draft in the chat. It shows the draft's id for now; the scene and person thumbnails, the prompt
 * and the options, the attachment status and a snapshot scene's attribution are what it grows into.
 */
export const DraftCard = <Msg>(h: Html.H<Msg>, options: DraftCardOptions) => {
  return h.section.attr('aria-label', 'Draft').class(styles.card).children(h.h2.class(styles.title).children('Draft'), h.p.class(styles.id).children(options.props.draftId));
};
