import { SOCIAL_CARD_HEIGHT, SOCIAL_CARD_WIDTH } from '@microeinhundert/docs/shared/model/site-paths.ts';
import { unindent } from '@microeinhundert/effect-kit';

import { PROFILE } from '#src/shared/model/profile.ts';

/**
 * What the social card shows, for a reader who cannot see it.
 */
export const SOCIAL_CARD_ALT = `${PROFILE.title}: whole-repository checks for npm-workspaces monorepos, against a baseline`;

/**
 * The social card as SVG, in the site's dark theme: the name, what it is, and a row of workspaces, each checked but
 * one, which the baseline records.
 */
export const SOCIAL_CARD_SVG = unindent`
  <svg xmlns="http://www.w3.org/2000/svg" width="${SOCIAL_CARD_WIDTH}" height="${SOCIAL_CARD_HEIGHT}" viewBox="0 0 ${SOCIAL_CARD_WIDTH} ${SOCIAL_CARD_HEIGHT}">
    <rect width="1200" height="630" fill="#0b1513"/>
    <rect x="0" y="614" width="1200" height="16" fill="#5fd4c2"/>
    <text x="96" y="190" font-family="Inter, DejaVu Sans, sans-serif" font-size="96" font-weight="700" fill="#5fd4c2">${PROFILE.title}</text>
    <text x="96" y="280" font-family="Inter, DejaVu Sans, sans-serif" font-size="52" font-weight="600" fill="#e8f3f1">Whole-repository checks for monorepos</text>
    <text x="96" y="342" font-family="Inter, DejaVu Sans, sans-serif" font-size="32" fill="#a9c2bd">Layout, names, dependencies and links, checked in one run</text>
    <text x="96" y="386" font-family="Inter, DejaVu Sans, sans-serif" font-size="32" fill="#a9c2bd">against a baseline of what the repository already has.</text>
    <rect x="96" y="460" width="220" height="80" rx="12" fill="none" stroke="#5fd4c2" stroke-width="3"/>
    <text x="206" y="510" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="26" fill="#e8f3f1">location ✓</text>
    <rect x="346" y="460" width="220" height="80" rx="12" fill="none" stroke="#5fd4c2" stroke-width="3"/>
    <text x="456" y="510" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="26" fill="#e8f3f1">name ✓</text>
    <rect x="596" y="460" width="240" height="80" rx="12" fill="none" stroke="#5fd4c2" stroke-width="3"/>
    <text x="716" y="510" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="26" fill="#e8f3f1">mention ✓</text>
    <rect x="866" y="460" width="238" height="80" rx="12" fill="#5fd4c2"/>
    <text x="985" y="510" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="26" font-weight="700" fill="#0b1513">baseline</text>
  </svg>
`;
