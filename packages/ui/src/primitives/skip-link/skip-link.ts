import type { Html } from '@effect/ui/html';

import styles from '#src/primitives/skip-link/skip-link.module.css';

/**
 * The first focusable element of every page, jumping past the navigation to the page content (`#main`).
 */
export const SkipLink = <Msg>(h: Html.H<Msg>) => {
  return h.a.attr('href', '#main').class(styles.skipLink).children('Skip to content');
};
