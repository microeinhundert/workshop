import type { Html } from '@effect/ui/html';

import type { DraftId } from '#src/shared/model/identifiers.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCardHeader}.
 */
export interface DraftCardHeaderOptions {
  /**
   * The draft's id.
   */
  readonly props: {
    readonly id: DraftId;
  };
}

/**
 * The head of the card, read first: its title and, on the same line, the draft's id, quiet and cut short when the card
 * is narrow.
 */
export const DraftCardHeader = <Msg>(h: Html.H<Msg>, options: DraftCardHeaderOptions) => {
  return h.header.class(styles.header).children(h.h2.class(styles.title).children('Draft'), h.p.class(styles.id).children(options.props.id));
};
