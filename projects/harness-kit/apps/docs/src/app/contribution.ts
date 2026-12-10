import type { DocsContribution } from '@microeinhundert/docs/shared/model/contribution.ts';
import { DOCS_ROUTE } from '@microeinhundert/docs/shared/model/site-paths.ts';

import { docs } from '#src/shared/lib/docs-collection.ts';
import { FAVICON_SVG } from '#src/shared/model/brand.ts';
import { HEADLINE, HIGHLIGHTS, INSTALL, MORE_LINKS, PITCH, READING_PATHS } from '#src/shared/model/landing.ts';
import { PROFILE } from '#src/shared/model/profile.ts';
import { SOCIAL_CARD_ALT, SOCIAL_CARD_SVG } from '#src/shared/model/social-card.ts';
import { HarnessKitMark } from '#src/shared/ui/harness-kit-mark.tsx';
import { LandingDemo } from '#src/shared/ui/landing-demo.tsx';
import { MDX_COMPONENTS } from '#src/shared/ui/mdx-components.ts';
import { PolicyRails } from '#src/shared/ui/policy-rails.tsx';

/**
 * What harness-kit contributes to the docs: its pages, the components they use, its mark, its landing page and its
 * social card.
 */
const CONTRIBUTION: DocsContribution = {
  ...PROFILE,
  brand: {
    faviconSvg: FAVICON_SVG,
    mark: HarnessKitMark,
  },
  docs,
  landing: {
    backdrop: PolicyRails,
    demo: LandingDemo,
    headline: HEADLINE,
    highlights: HIGHLIGHTS,
    install: INSTALL,
    moreLinks: MORE_LINKS,
    paths: READING_PATHS,
    pitch: PITCH,
    primaryAction: {
      label: 'Quick start',
      to: `${DOCS_ROUTE}/getting-started/quick-start`,
    },
  },
  mdxComponents: MDX_COMPONENTS,
  socialCard: {
    alt: SOCIAL_CARD_ALT,
    svg: SOCIAL_CARD_SVG,
  },
};

export default CONTRIBUTION;
