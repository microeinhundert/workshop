import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/page-inset/page-inset.module.css';

/**
 * How wide a page's content runs: across the whole page inside the side gutters (`full`), in the centered reading
 * column (`column`), or in the centered page, which stops growing on very wide screens (`page`).
 */
export type PageInsetWidth = 'column' | 'full' | 'page';

/**
 * Props of {@link PageInset}: how wide the content runs.
 */
export interface PageInsetProps {
  readonly width: PageInsetWidth;
}

/**
 * Options of {@link PageInset}.
 */
export interface PageInsetOptions {
  /**
   * The props of {@link PageInset}.
   */
  readonly props: PageInsetProps;
}

/**
 * The options of {@link PageInset} for each width, so a page names the width it runs in:
 * `PageInset(h, PAGE_INSET.column)`.
 */
export const PAGE_INSET: { readonly [Key in PageInsetWidth]: PageInsetOptions } = {
  column: {
    props: {
      width: 'column',
    },
  },
  full: {
    props: {
      width: 'full',
    },
  },
  page: {
    props: {
      width: 'page',
    },
  },
};

/**
 * The side insets of a page's content, the one place a page keeps its content off the screen's edges: the content
 * the caller chains fills the width it is given, and the component inside keeps only its own vertical rhythm.
 * Backgrounds that run edge to edge, like a group's cover, stay outside it.
 */
export const PageInset = <Msg>(h: Html.H<Msg>, options: PageInsetOptions) => {
  return h.div.class(styles[options.props.width]);
};
