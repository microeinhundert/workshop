import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';

import { DOCS_TITLE, REPOSITORY_URL } from '#src/shared/model/docs-site.ts';

/**
 * What every layout of the site shares: the title in the navigation bar and the link to the repository.
 */
export const LAYOUT_OPTIONS: BaseLayoutProps = {
  githubUrl: REPOSITORY_URL,
  nav: {
    title: DOCS_TITLE,
  },
};
