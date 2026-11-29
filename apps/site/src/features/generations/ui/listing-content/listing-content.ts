import type { Html } from '@effect/ui/html';

import styles from '#src/features/generations/ui/listing-content/listing-content.module.css';

/**
 * The content of a listing, below the page header the topbar overlaps: the grid, or the failure's copy, that the caller
 * chains.
 */
export const ListingContent = <Msg>(h: Html.H<Msg>) => {
  return h.div.class(styles.content);
};
