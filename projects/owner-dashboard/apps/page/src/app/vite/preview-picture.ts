import { unindent } from '@microeinhundert/effect-kit';
import type { Look } from '@microeinhundert/flow-map/image';

/**
 * The preview picture of the page as an SVG: work that leads to the owner. A blue block with the dot of what is at work
 * is joined to a yellow one, which holds the tick the owner sets. It has no words, since it is seen as small as a card.
 */
export const previewPicture = ({ color }: Look) => {
  return unindent`
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
      <rect width="1200" height="630" fill="${color('color-ground-tinted')}"/>
      <path d="M600 315H740" stroke="${color('color-line-strong')}" stroke-width="20"/>
      <rect x="120" y="135" width="500" height="360" rx="56" fill="${color('color-working')}"/>
      <circle cx="206" cy="221" r="30" fill="${color('color-on-working')}"/>
      <rect x="720" y="135" width="360" height="360" rx="56" fill="${color('color-due')}"/>
      <path d="M802 324L868 390L1002 248" fill="none" stroke="${color('color-on-due')}" stroke-width="46" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
};
