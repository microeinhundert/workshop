import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/section-title/section-title.module.css';

/**
 * The title of a section of a panel or sheet: a small, muted, capitalized third-level heading that names a group of
 * facts or controls without competing with the panel's own title; the caller chains its text and the class that places
 * it.
 */
export const SectionTitle = <Msg>(h: Html.H<Msg>) => {
  return h.h3.class(styles.title);
};
