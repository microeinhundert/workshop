import type { Handle, RemixNode } from 'remix/component';

import { classNames } from '@/shared/ui/class-names';

import styles from '@/shared/ui/page-topline.module.css';

/**
 * Props of {@link PageTopline}: the breadcrumb or back link and the privacy label, and whether the line sits closer to
 * the heading, as on detail pages.
 */
interface PageToplineProps {
  readonly children?: RemixNode;
  readonly compact?: boolean;
}

/**
 * The line above a page heading: where the page sits on the left, its privacy on the right.
 */
export const PageTopline = (handle: Handle<PageToplineProps>) => {
  return () => {
    return <div class={classNames(styles.topline, handle.props.compact === true ? styles.compact : undefined)}>{handle.props.children}</div>;
  };
};
