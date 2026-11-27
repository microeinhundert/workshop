import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/page-inset/page-inset.module.css';

/**
 * How wide a page's content runs: across the whole page inside the side gutters (`full`), in the centered reading
 * column (`column`), or in the centered page, which stops growing on very wide screens (`page`).
 */
export type PageInsetWidth = 'column' | 'full' | 'page';

/**
 * The side insets of a page's content, the one place a page keeps its content off the screen's edges: the content
 * the caller chains fills the width it is given, and the component inside keeps only its own vertical rhythm.
 * Backgrounds that run edge to edge, like a group's cover, stay outside it.
 */
export const PageInset = <Msg>(h: Html.H<Msg>, width: PageInsetWidth) => {
  return h.div.class(styles[width]);
};
