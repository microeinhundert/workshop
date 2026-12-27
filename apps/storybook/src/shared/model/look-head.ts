import { unindent } from '@microeinhundert/effect-kit';
import { SITE_COLORS, siteColorStyles } from '@microeinhundert/site-look';
import { TYPEFACE_STYLESHEET } from '@microeinhundert/site-look/typeface';
import { String } from 'effect';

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
 * What the theme cannot say, against the names Storybook gives its elements. They change with its version, and the test
 * of the built Storybook holds each of these.
 *
 * - The entry that is chosen has the ground of what is chosen and the accent as its ink. Storybook fills it with the
 *   accent and writes in white, which is the loudest thing in the window.
 * - The icons of the list differ in form alone. Storybook gives each kind a hue of its own, five in one narrow column.
 * - A story keeps the window size it asks for, and is made smaller from its corner (`fitFrames`).
 */
const FRAME_STYLES = unindent`
  .sidebar-container svg[type] { color: var(--muted) !important; }
  [data-item-id][data-selected='true'], [data-item-id][data-selected='true'] svg[type] { color: var(--accent) !important; }
  [data-item-id][data-selected='true']::before { background: var(--tint) !important; }
  [data-dragging][data-scale] { flex-shrink: 0; transform-origin: 0 0; }
  .fitted-canvas { display: contents; }
`;

/**
 * The ground of a page while Storybook prepares it, which is white of its own.
 */
const PREPARING_STYLES = `.sb-preparing-docs, .sb-preparing-story { background-color: light-dark(${SITE_COLORS.light.paper}, ${SITE_COLORS.dark.paper}); color-scheme: light dark; }`;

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

  return `<meta name="application-name" content="${repository}">${way}${TYPEFACE_LINK}<style>${siteColorStyles}${FRAME_STYLES}</style>`;
};

/**
 * What the head of the page inside it gets, which shows the stories and the docs pages.
 */
export const pageHead = `${TYPEFACE_LINK}<style>${PREPARING_STYLES}</style>`;

/**
 * A head with the shell's part behind what others have put there, if anyone has.
 */
export const headWith = (head: string | undefined, own: string): string => {
  return String.concat(head ?? '', own);
};
