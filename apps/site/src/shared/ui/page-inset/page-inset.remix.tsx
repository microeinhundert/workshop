import type { Handle, RemixNode } from 'remix/component';

import styles from '#src/shared/ui/page-inset/page-inset.module.css';

/**
 * How wide a page's content runs: across the whole page inside the side gutters, in the centered reading column, or
 * in the centered page, which stops growing on very wide screens.
 */
type PageInsetWidth = 'column' | 'full' | 'page';

/**
 * Props of {@link PageInset}: the content it lays out, and how wide that content runs.
 */
interface PageInsetProps {
  readonly children?: RemixNode;
  readonly width: PageInsetWidth;
}

/**
 * The side insets of a page's content, the one place a page keeps its content off the screen's edges: the content
 * fills the width it is given, and the component inside keeps only its own vertical rhythm. Backgrounds that run edge
 * to edge, like a group's cover, stay outside it.
 */
export const PageInset = (handle: Handle<PageInsetProps>) => {
  return () => {
    const { children, width } = handle.props;

    return <div class={styles[width]}>{children}</div>;
  };
};
