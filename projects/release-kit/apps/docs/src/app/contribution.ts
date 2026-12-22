import { DOCS_ROUTE, type DocsContribution } from '@microeinhundert/docs';

import { docs } from '#src/shared/lib/docs-collection.ts';
import { FAVICON_SVG } from '#src/shared/model/brand.ts';
import { DEMO_BAND, HEADLINE, HIGHLIGHTS, HIGHLIGHTS_BAND, INSTALL, MORE_LINKS, PITCH, READING_PATHS } from '#src/shared/model/landing.ts';
import { PROFILE } from '#src/shared/model/profile.ts';
import { SOCIAL_CARD_ALT, SOCIAL_CARD_SVG } from '#src/shared/model/social-card.ts';
import { LandingDemo } from '#src/shared/ui/landing-demo.tsx';
import { LaneTracks } from '#src/shared/ui/lane-tracks.tsx';
import { ReleaseKitMark } from '#src/shared/ui/release-kit-mark.tsx';

/**
 * What release-kit contributes to the docs: its pages, its mark, its landing page and its social card.
 */
const CONTRIBUTION: DocsContribution = {
  ...PROFILE,
  brand: {
    faviconSvg: FAVICON_SVG,
    mark: ReleaseKitMark,
  },
  docs,
  landing: {
    backdrop: LaneTracks,
    demo: LandingDemo,
    demoBand: DEMO_BAND,
    headline: HEADLINE,
    highlights: HIGHLIGHTS,
    highlightsBand: HIGHLIGHTS_BAND,
    install: INSTALL,
    moreLinks: MORE_LINKS,
    paths: READING_PATHS,
    pitch: PITCH,
    primaryAction: {
      label: 'Your first release',
      to: `${DOCS_ROUTE}/getting-started/first-release`,
    },
  },
  mdxComponents: {},
  socialCard: {
    alt: SOCIAL_CARD_ALT,
    svg: SOCIAL_CARD_SVG,
  },
};

export default CONTRIBUTION;
