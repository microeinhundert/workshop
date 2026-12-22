import { SOCIAL_CARD_HEIGHT, SOCIAL_CARD_WIDTH } from '@microeinhundert/docs';
import { unindent } from '@microeinhundert/effect-kit';

import CARD_PICTURE from '#src/shared/assets/captures/social-card.jpg?inline';
import { PROFILE } from '#src/shared/model/profile.ts';

/**
 * What the social card shows, for a reader who cannot see it.
 */
export const SOCIAL_CARD_ALT = `${PROFILE.title}: a concert stage in magenta, its beams spread like wings over the crowd, and the words "Program a concert stage"`;

/**
 * The card's picture, written into the card as data, which only the build's server half reads: the browser's half holds
 * the card's text without it.
 */
const picture = import.meta.env.SSR ? CARD_PICTURE : '';

/**
 * The social card as SVG: a picture of the stage, darker at the foot, where the name and what the docs are for stand.
 */
export const SOCIAL_CARD_SVG = unindent`
  <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${SOCIAL_CARD_WIDTH}" height="${SOCIAL_CARD_HEIGHT}" viewBox="0 0 ${SOCIAL_CARD_WIDTH} ${SOCIAL_CARD_HEIGHT}">
    <defs>
      <linearGradient id="foot" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0.45" stop-color="#07080d" stop-opacity="0"/>
        <stop offset="0.8" stop-color="#07080d" stop-opacity="0.92"/>
        <stop offset="1" stop-color="#07080d"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="630" fill="#07080d"/>
    <image x="0" y="-60" width="1200" height="630" xlink:href="${picture}"/>
    <rect width="1200" height="630" fill="url(#foot)"/>
    <text x="80" y="505" font-family="Inter, DejaVu Sans, sans-serif" font-size="92" font-weight="700" letter-spacing="-2" fill="#ffffff">${PROFILE.title}</text>
    <text x="82" y="566" font-family="Inter, DejaVu Sans, sans-serif" font-size="34" fill="#c9ccdb">Program a concert stage: lights, lasers, screens and pyro</text>
    <rect x="0" y="618" width="1200" height="12" fill="#ff4f99"/>
  </svg>
`;
