import { Option } from 'effect';
import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { createElement, type ReactElement } from 'react';
import { CONTRIBUTION, DOCS_TITLE, RELEASE, REPOSITORY_URL } from 'virtual:docs-site';

import { ProjectName } from '#src/shared/ui/project-name.tsx';

/**
 * The project's logo mark beside its name and the version its
 * docs cover, as the navigation bar of every page shows them.
 */
export const NAV_TITLE: ReactElement = createElement(ProjectName, {
  mark: CONTRIBUTION.brand.mark,
  release: RELEASE,
  title: DOCS_TITLE,
});

/**
 * What every layout of the site shares: the logo mark, the name and the covered version in the navigation bar, and the
 * GitHub link to the repository the root manifest names (none where it names none).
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
