import type { Handle, RemixNode } from 'remix/component';

import { classNames } from '@/shared/ui/class-names';

import styles from '@/shared/ui/page.module.css';

/**
 * How wide a page's content column grows: the full library width, or the narrower connection and detail columns.
 */
type PageWidth = 'connection' | 'detail' | 'library';

/**
 * Props of {@link Page}: its width and its content.
 */
interface PageProps {
  readonly children?: RemixNode;
  readonly width: PageWidth;
}

/**
 * The centered, padded content column of a page.
 */
export const Page = (handle: Handle<PageProps>) => {
  return () => {
    const { width } = handle.props;

    return <div class={classNames(styles.page, width === 'library' ? undefined : styles[width])}>{handle.props.children}</div>;
  };
};
