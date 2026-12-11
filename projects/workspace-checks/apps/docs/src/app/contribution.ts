import type { DocsContribution } from '@microeinhundert/docs/shared/model/contribution.ts';
import { DOCS_ROUTE } from '@microeinhundert/docs/shared/model/site-paths.ts';

import { docs } from '#src/shared/lib/docs-collection.ts';
import { FAVICON_SVG } from '#src/shared/model/brand.ts';
import { HEADLINE, HIGHLIGHTS, INSTALL, MORE_LINKS, PITCH, READING_PATHS } from '#src/shared/model/landing.ts';
import { PROFILE } from '#src/shared/model/profile.ts';
import { SOCIAL_CARD_ALT, SOCIAL_CARD_SVG } from '#src/shared/model/social-card.ts';
import { LandingDemo } from '#src/shared/ui/landing-demo.tsx';
import { WorkspaceChecksMark } from '#src/shared/ui/workspace-checks-mark.tsx';
import { WorkspaceGrid } from '#src/shared/ui/workspace-grid.tsx';

/**
 * What workspace-checks contributes to the docs: its pages, its mark, its landing page and its social card.
 */
const CONTRIBUTION: DocsContribution = {
  ...PROFILE,
  brand: {
    faviconSvg: FAVICON_SVG,
    mark: WorkspaceChecksMark,
  },
  docs,
  landing: {
    backdrop: WorkspaceGrid,
    demo: LandingDemo,
    headline: HEADLINE,
    highlights: HIGHLIGHTS,
    install: INSTALL,
    moreLinks: MORE_LINKS,
    paths: READING_PATHS,
    pitch: PITCH,
    primaryAction: {
      label: 'Get started',
      to: `${DOCS_ROUTE}/getting-started`,
    },
  },
  mdxComponents: {},
  socialCard: {
    alt: SOCIAL_CARD_ALT,
    svg: SOCIAL_CARD_SVG,
  },
};

export default CONTRIBUTION;
