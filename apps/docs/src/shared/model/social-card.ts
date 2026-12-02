import { unindent } from '@microeinhundert/effect-kit';

import { DOCS_TITLE } from '#src/shared/model/docs-site.ts';

/**
 * The path, relative to the site's base, of the image a link preview of any page shows.
 */
export const SOCIAL_CARD_PATH = 'social-card.png';

/**
 * The width of the social card in pixels: with its height, the 1.91:1 that Open Graph and large cards show uncropped.
 */
export const SOCIAL_CARD_WIDTH = 1200;

/**
 * The height of the social card in pixels.
 */
export const SOCIAL_CARD_HEIGHT = 630;

/**
 * What the social card shows, for a reader who cannot see it.
 */
export const SOCIAL_CARD_ALT = `${DOCS_TITLE}: guardrails for coding agents`;

/**
 * The social card as SVG, in the site's dark theme: the name, what it is, and a refused command as the agent reads it.
 */
export const SOCIAL_CARD_SVG = unindent`
  <svg xmlns="http://www.w3.org/2000/svg" width="${SOCIAL_CARD_WIDTH}" height="${SOCIAL_CARD_HEIGHT}" viewBox="0 0 ${SOCIAL_CARD_WIDTH} ${SOCIAL_CARD_HEIGHT}">
    <rect width="1200" height="630" fill="#0c1417"/>
    <rect x="0" y="0" width="16" height="630" fill="#5ad8c3"/>
    <text x="96" y="200" font-family="Inter, DejaVu Sans, sans-serif" font-size="104" font-weight="700" fill="#5ad8c3">${DOCS_TITLE}</text>
    <text x="96" y="290" font-family="Inter, DejaVu Sans, sans-serif" font-size="52" font-weight="600" fill="#eef4f4">Guardrails for coding agents</text>
    <text x="96" y="352" font-family="Inter, DejaVu Sans, sans-serif" font-size="32" fill="#a9bcbd">Claude Code hooks answered by one command line,</text>
    <text x="96" y="396" font-family="Inter, DejaVu Sans, sans-serif" font-size="32" fill="#a9bcbd">configured in TypeScript.</text>
    <rect x="96" y="454" width="1008" height="112" rx="16" fill="#131f22" stroke="#2c4a4a" stroke-width="2"/>
    <text x="132" y="522" font-family="DejaVu Sans Mono, monospace" font-size="32" fill="#eef4f4">$ git push --force origin main</text>
    <rect x="884" y="482" width="188" height="56" rx="28" fill="#5b1f24"/>
    <text x="978" y="521" text-anchor="middle" font-family="Inter, DejaVu Sans, sans-serif" font-size="30" font-weight="700" fill="#ffb4b4">refused</text>
  </svg>
`;
