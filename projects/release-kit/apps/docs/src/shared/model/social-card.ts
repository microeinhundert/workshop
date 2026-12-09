import { SOCIAL_CARD_HEIGHT, SOCIAL_CARD_WIDTH } from '@microeinhundert/docs/shared/model/site-paths.ts';
import { unindent } from '@microeinhundert/effect-kit';

import { PROFILE } from '#src/shared/model/profile.ts';

/**
 * What the social card shows, for a reader who cannot see it.
 */
export const SOCIAL_CARD_ALT = `${PROFILE.title}: releases from GitHub Actions, into lanes`;

/**
 * The social card as SVG, in the site's dark theme: the name, what it is, and two lanes with a release promoted from
 * one into the other.
 */
export const SOCIAL_CARD_SVG = unindent`
  <svg xmlns="http://www.w3.org/2000/svg" width="${SOCIAL_CARD_WIDTH}" height="${SOCIAL_CARD_HEIGHT}" viewBox="0 0 ${SOCIAL_CARD_WIDTH} ${SOCIAL_CARD_HEIGHT}">
    <rect width="1200" height="630" fill="#16110b"/>
    <rect x="0" y="614" width="1200" height="16" fill="#f8b458"/>
    <text x="96" y="190" font-family="Inter, DejaVu Sans, sans-serif" font-size="104" font-weight="700" fill="#f8b458">${PROFILE.title}</text>
    <text x="96" y="280" font-family="Inter, DejaVu Sans, sans-serif" font-size="52" font-weight="600" fill="#f6efe6">Releases from GitHub Actions, into lanes</text>
    <text x="96" y="342" font-family="Inter, DejaVu Sans, sans-serif" font-size="32" fill="#c7b9a8">npm packages and Pages sites, versioned by Changesets,</text>
    <text x="96" y="386" font-family="Inter, DejaVu Sans, sans-serif" font-size="32" fill="#c7b9a8">approved by a person where a lane asks for it.</text>
    <line x1="96" y1="470" x2="1104" y2="470" stroke="#4a3a28" stroke-width="4" stroke-dasharray="18 14"/>
    <line x1="96" y1="550" x2="1104" y2="550" stroke="#4a3a28" stroke-width="4" stroke-dasharray="18 14"/>
    <text x="96" y="458" font-family="DejaVu Sans Mono, monospace" font-size="26" fill="#c7b9a8">prod</text>
    <text x="96" y="538" font-family="DejaVu Sans Mono, monospace" font-size="26" fill="#c7b9a8">staging</text>
    <rect x="420" y="522" width="250" height="56" rx="28" fill="#2a2015" stroke="#f8b458" stroke-width="2"/>
    <text x="545" y="560" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="28" fill="#f6efe6">1.4.0</text>
    <rect x="780" y="442" width="250" height="56" rx="28" fill="#f8b458"/>
    <text x="905" y="480" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="28" font-weight="700" fill="#16110b">1.4.0</text>
  </svg>
`;
