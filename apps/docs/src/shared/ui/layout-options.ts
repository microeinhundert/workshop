import { Function, Option } from 'effect';
import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { createElement, type ReactElement } from 'react';
import { CONTRIBUTION, DOCS_TITLE, RELEASE, REPOSITORY_URL } from 'virtual:docs-site';

import { npmLinks } from '#src/shared/ui/npm-links.tsx';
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
 * What the layouts share whatever repository the root manifest names:
 * the navigation bar's title and the link to the package on npm.
 */
const SHARED_OPTIONS: BaseLayoutProps = {
  links: [...npmLinks(RELEASE)],
  nav: {
    title: NAV_TITLE,
  },
};

/**
 * What every layout of the site shares: the logo mark, the name and the covered version in the
 * navigation bar, the link to the package on npm (none for a project without a released package),
 * and the GitHub link to the repository the root manifest names (none where it names none).
 */
export const LAYOUT_OPTIONS: BaseLayoutProps = Option.match(Option.fromUndefinedOr(REPOSITORY_URL), {
  onNone: Function.constant(SHARED_OPTIONS),
  onSome: (githubUrl): BaseLayoutProps => {
    return {
      ...SHARED_OPTIONS,
      githubUrl,
    };
  },
});
