import type { Handle, RemixNode } from 'remix/component';

import styles from '#src/components/navigation-link/navigation-link.module.css';

/**
 * Props of {@link NavigationLink}: its target, whether it is the current page, and its label.
 */
interface NavigationLinkProps {
  readonly children?: RemixNode;
  readonly current: boolean;
  readonly href: string;
}

/**
 * A sidebar link to a Studio page, marked with `aria-current="page"` while that page is shown.
 */
export const NavigationLink = (handle: Handle<NavigationLinkProps>) => {
  return () => {
    return (
      <a aria-current={handle.props.current ? 'page' : undefined} class={styles.link} data-rmx-prefetch="intent" href={handle.props.href}>
        {handle.props.children}
      </a>
    );
  };
};
