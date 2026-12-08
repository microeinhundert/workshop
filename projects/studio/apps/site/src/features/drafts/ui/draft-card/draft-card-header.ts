import type { Html } from '@effect/ui/html';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * The head of the card, read first: its title.
 */
export const DraftCardHeader = <Msg>(h: Html.H<Msg>) => {
  return h.header.class(styles.header).children(h.h2.class(styles.title).children('Draft'));
};
