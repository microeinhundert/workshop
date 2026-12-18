import { Option } from 'effect';
import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { createElement, type ReactElement } from 'react';
import { CONTRIBUTION, DOCS_TITLE, REPOSITORY_URL } from 'virtual:docs-site';

/**
 * The project's logo mark beside its name, as the navigation bar shows them: the mark in the accent colour, the name as
 * its wordmark.
 */
export const NAV_TITLE: ReactElement = createElement(
  'span',
  {
    className: 'inline-flex items-center gap-2 font-semibold tracking-[-0.015em]',
  },
  createElement(CONTRIBUTION.brand.mark, {
    className: 'size-5 shrink-0 text-fd-primary',
  }),
  DOCS_TITLE,
);

/**
 * What every layout of the site shares: the logo mark and the name in the navigation bar, and the GitHub link to the
 * repository the root manifest names (none where it names none).
 */
export const LAYOUT_OPTIONS: BaseLayoutProps = Option.match(Option.fromUndefinedOr(REPOSITORY_URL), {
  onNone: (): BaseLayoutProps => {
    return {
      nav: {
        title: NAV_TITLE,
      },
    };
  },
  onSome: (githubUrl): BaseLayoutProps => {
    return {
      githubUrl,
      nav: {
        title: NAV_TITLE,
      },
    };
  },
});
