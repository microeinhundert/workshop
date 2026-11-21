import type { Handle, RemixNode } from 'remix/component';

import { Eyebrow } from '#src/components/eyebrow/eyebrow.tsx';
import { classNames } from '#src/lib/class-names.ts';

import styles from '#src/components/page-heading/page-heading.module.css';

/**
 * Props of {@link PageHeading}: the eyebrow, title and introduction, the introduction's id when other elements
 * refer to it, whether the heading sits closer to the content, as on detail pages, and the page's main actions.
 */
interface PageHeadingProps {
  readonly children?: RemixNode;
  readonly compact?: boolean;
  readonly eyebrow: string;
  readonly intro: string;
  readonly introId?: string;
  readonly title: string;
}

/**
 * A page's heading: eyebrow, title with its accent dot and introduction, with the page's main actions beside them.
 */
export const PageHeading = (handle: Handle<PageHeadingProps>) => {
  return () => {
    const { props } = handle;

    return (
      <header
        class={classNames(styles.heading, {
          [styles.compact]: props.compact,
        })}
      >
        <div>
          <Eyebrow class={styles.eyebrow} text={props.eyebrow} />
          <h1>
            {props.title}
            <span class={styles.dot}>.</span>
          </h1>
          <p class={styles.intro} id={props.introId}>
            {props.intro}
          </p>
        </div>
        {props.children}
      </header>
    );
  };
};
