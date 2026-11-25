import { ChevronLeftIcon } from '@studio/icons/chevron-left.tsx';
import { IconButtonLink } from '@studio/ui/components/icon-button/icon-button.tsx';
import { classNames } from '@studio/ui/lib/class-names.ts';
import { Function, Option } from 'effect';
import type { Handle, RemixNode } from 'remix/component';

import styles from '#src/shared/ui/page-topbar/page-topbar.module.css';

/**
 * Props of {@link PageTopbar}: the page's title, the line of facts under it, the controls beside it, on a page
 * opened from another one, where its back button leads, and whether the head hides the content beneath it.
 */
interface PageTopbarProps {
  readonly back?: string;
  readonly children?: RemixNode;
  readonly facts?: RemixNode;
  readonly opaque?: boolean;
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
      <IconButtonLink class={styles.back} data-rmx-prefetch="intent" href={handle.props.href} label="Back">
        <ChevronLeftIcon />
      </IconButtonLink>
    );
  };
};

/**
 * The head of a page, floating above its content: the title and its facts on the left, the page's controls on the
 * right. Over images it lies on a scrim that darkens and blurs them as they scroll beneath it and fades out towards
 * its bottom edge; an opaque head, for a page of text, hides what scrolls beneath it behind a band of the canvas.
 */
export const PageTopbar = (handle: Handle<PageTopbarProps>) => {
  return () => {
    const { props } = handle;

    return (
      <header
        class={classNames(styles.topbar, {
          [styles.opaque]: props.opaque,
        })}
      >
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
