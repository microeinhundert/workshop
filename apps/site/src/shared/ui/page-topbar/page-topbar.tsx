import { ChevronLeftIcon } from '@studio/icons/chevron-left.tsx';
import { IconButtonLink } from '@studio/ui/components/icon-button/icon-button.tsx';
import { ProgressiveBlur } from '@studio/ui/components/progressive-blur/progressive-blur.tsx';
import { classNames } from '@studio/ui/lib/class-names.ts';
import { Function, Option } from 'effect';
import type { Handle, RemixNode } from 'remix/component';

import styles from '#src/shared/ui/page-topbar/page-topbar.module.css';

/**
 * Props of {@link PageTopbar}: the page's title, the line of facts under it, the controls beside it, on a page
 * opened from another one, where its back button leads, and whether the head sticks in the page's flow.
 */
interface PageTopbarProps {
  readonly back?: string;
  readonly children?: RemixNode;
  readonly facts?: RemixNode;
  readonly sticky?: boolean;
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
 * right. It lies on a progressive blur that darkens and blurs what scrolls beneath it and fades out towards its bottom
 * edge; a
 * sticky head, for a page of text, takes its own room in the page so the text starts below it.
 */
export const PageTopbar = (handle: Handle<PageTopbarProps>) => {
  return () => {
    const { props } = handle;

    return (
      <header
        class={classNames(styles.topbar, {
          [styles.sticky]: props.sticky,
        })}
      >
        <ProgressiveBlur class={styles.blur} tone="dense" />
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
