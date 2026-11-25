import { Function, Option } from 'effect';
import type { Handle, RemixNode } from 'remix/component';

import styles from '#src/shared/ui/page-topbar/page-topbar.module.css';

/**
 * Props of {@link PageTopbar}: the page's title, the line of facts under it, the controls beside it and, on a page
 * opened from another one, where its back button leads.
 */
interface PageTopbarProps {
  readonly back?: string;
  readonly children?: RemixNode;
  readonly facts?: RemixNode;
  readonly title: string;
}

/**
 * The round glass button that leads back to the page this one was opened from.
 */
export const PageTopbarBack = (
  handle: Handle<{
    readonly href: string;
  }>,
) => {
  return () => {
    return (
      <a aria-label="Back" class={styles.back} data-rmx-prefetch="intent" href={handle.props.href}>
        <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" viewBox="0 0 24 24">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </a>
    );
  };
};

/**
 * The head of a page, floating above its images: the title and its facts on the left, the page's controls on the
 * right, over a scrim that darkens and blurs the images scrolling beneath it and fades out towards its bottom edge.
 */
export const PageTopbar = (handle: Handle<PageTopbarProps>) => {
  return () => {
    const { props } = handle;

    return (
      <header class={styles.topbar}>
        {Option.match(Option.fromUndefinedOr(props.back), {
          onNone: Function.constNull,
          onSome: (href) => {
            return <PageTopbarBack href={href} />;
          },
        })}
        <div class={styles.heading}>
          <h1>{props.title}</h1>
          <p class={styles.facts}>{props.facts}</p>
        </div>
        <div class={styles.controls}>{props.children}</div>
      </header>
    );
  };
};
