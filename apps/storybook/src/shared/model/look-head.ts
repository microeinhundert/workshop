import { unindent } from '@microeinhundert/effect-kit';
import { SITE_COLORS, type SiteColors, siteColorStyles } from '@microeinhundert/site-look';
import { TYPEFACE_STYLESHEET } from '@microeinhundert/site-look/typeface';
import { String } from 'effect';

import { BRAND_STYLES } from '#src/shared/model/brand-title.ts';

/**
 * The folder of the built pages the typeface is in.
 */
export const TYPEFACE_FOLDER = 'fonts';

/**
 * The typeface, for the frame of the Storybook and for its docs pages. It is there for whoever names it, which no
 * project's parts do.
 */
const TYPEFACE_LINK = `<link rel="stylesheet" href="./${TYPEFACE_FOLDER}/${TYPEFACE_STYLESHEET}">`;

/**
 * A colour in the scheme the page has.
 */
const inBoth = (name: keyof SiteColors): string => {
  return `light-dark(${SITE_COLORS.light[name]}, ${SITE_COLORS.dark[name]})`;
};

/**
 * The star of a prop that has to be given, whose orange is too pale for text on paper.
 */
const REQUIRED_STYLES = `.docblock-argstable [title='Required'] { color: ${inBoth('ink')} !important; color-scheme: light dark; }`;

/**
 * Code in a sentence of a docs page: on a tone of the paper, as the site has it. Storybook gives it a blue of its own,
 * which no setting of the theme reaches.
 */
const CODE_STYLES = `.sbdocs :not(pre) > code { background: ${inBoth('tint')} !important; border-color: ${inBoth('rule')} !important; color: ${inBoth('ink')} !important; color-scheme: light dark; }`;

/**
 * The heading over the stories of a docs page keeps its distance from the name of the first one.
 */
const STORIES_STYLES = '.sbdocs #stories { margin-block-end: 1.5rem; }';

/**
 * What the theme cannot say, against the names Storybook gives its elements. They change with its version, and the test
 * of the built Storybook holds each of these.
 *
 * - The entry that is chosen has the ground of what is chosen and the accent as its ink. Storybook fills it with the
 *   accent and writes in white, which is the loudest thing in the window.
 * - The icons of the list differ in form alone. Storybook gives each kind a hue of its own, five in one narrow column.
 * - Text that Storybook dims or colours below the contrast text needs: what a story has fixed in the toolbar, the word
 *   of a switch that is not chosen, and the result of a story's steps, on its bright green or red.
 * - A story keeps the window size it asks for, and is made smaller from its corner (`fitFrames`).
 */
const FRAME_STYLES = unindent`
  .sidebar-container svg[type] { color: var(--muted) !important; }
  [data-item-id][data-selected='true'], [data-item-id][data-selected='true'] svg[type] { color: var(--accent) !important; }
  [data-item-id][data-selected='true']::before { background: var(--tint) !important; }
  .sb-bar [aria-disabled='true'] { color: var(--muted) !important; opacity: 1 !important; }
  .sb-bar [aria-disabled='true'][aria-haspopup] { background: var(--tint) !important; }
  .docblock-argstable label > [aria-hidden='true'] { color: var(--muted) !important; }
  .docblock-argstable input:checked ~ span:last-of-type, .docblock-argstable input:not(:checked) ~ [aria-hidden='true']:first-of-type { color: var(--ink) !important; }
  [aria-label^='Story status:'] { color: ${SITE_COLORS.light.ink} !important; }
  ${REQUIRED_STYLES}
  [data-dragging][data-scale] { flex-shrink: 0; transform-origin: 0 0; }
  .fitted-canvas { display: contents; }
`;

/**
 * The ground of a page while Storybook prepares it, which is white of its own.
 */
const PREPARING_STYLES = `.sb-preparing-docs, .sb-preparing-story { background-color: ${inBoth('paper')}; color-scheme: light dark; }`;

/**
 * What the frame of a Storybook is told of where it stands.
 */
interface Place {
  /**
   * Whether it is served as a part of the site, one folder below its root.
   */
  readonly isInSite: boolean;
  /**
   * The name of the repository.
   */
  readonly repository: string;
}

/**
 * What the head of the frame gets: the repository's name, the way up to the site, the colours and the typeface. The way
 * is relative, so it holds below any path the site is served at.
 */
export const frameHead = ({ isInSite, repository }: Place): string => {
  const way = isInSite ? '<link rel="up" href="../">' : '';

  return `<meta name="application-name" content="${repository}">${way}${TYPEFACE_LINK}<style>${siteColorStyles}${BRAND_STYLES}${FRAME_STYLES}</style>`;
};

/**
 * What the head of the page inside it gets, which shows the stories and the docs pages.
 */
export const pageHead = `${TYPEFACE_LINK}<style>${PREPARING_STYLES}${CODE_STYLES}${REQUIRED_STYLES}${STORIES_STYLES}</style>`;

/**
 * A head with the shell's part behind what others have put there, if anyone has.
 */
export const headWith = (head: string | undefined, own: string): string => {
  return String.concat(head ?? '', own);
};
