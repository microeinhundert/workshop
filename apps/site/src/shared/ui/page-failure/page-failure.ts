import type { Html } from '@effect/ui/html';
import { AlertIcon } from '@studio/icons/shared/ui/alert.ts';
import { ButtonLink } from '@studio/ui/shared/ui/button/button.ts';

import { libraryPageHref } from '#src/shared/ui/listing-pages.ts';

import styles from '#src/shared/ui/page-failure/page-failure.module.css';

/**
 * Props of {@link PageFailure}: the message of the failure, shown under the title.
 */
export interface PageFailureProps {
  readonly message: string;
}

/**
 * Options of {@link PageFailure}: its `props`.
 */
export interface PageFailureOptions {
  readonly props: PageFailureProps;
}

/**
 * The state every page shows when its query failed before it held anything, the counterpart of the empty state: an
 * alert icon in a glass lens, the title, the failure's message as muted text and the way back to the library. It sits
 * in the page's own inset.
 */
export const PageFailure = <Msg>(h: Html.H<Msg>, options: PageFailureOptions) => {
  return h.section
    .attr('id', 'failure-state')
    .class(styles.failure)
    .children(
      h.span.attr('aria-hidden', 'true').class(styles.lens).children(AlertIcon(h)),
      h.h2.class(styles.title).children('Something went wrong'),
      h.p.attr('role', 'alert').class(styles.text).children(options.props.message),
      ButtonLink(h, {
        props: {
          href: libraryPageHref(undefined),
          variant: 'secondary',
        },
      }).children('Open library'),
    );
};
