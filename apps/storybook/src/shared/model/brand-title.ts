import { unindent } from '@microeinhundert/effect-kit';

/**
 * The arrow to the left of Storybook's own icons, whose component cannot be drawn into the text the theme takes.
 */
const ARROW_LEFT = 'M5.354 2.146a.5.5 0 010 .708L1.707 6.5H13.5a.5.5 0 010 1H1.707l3.647 3.646a.5.5 0 01-.708.708l-4.5-4.5a.5.5 0 010-.708l4.5-4.5a.5.5 0 01.708 0z';

/**
 * The arrow in front of the name. What it says to a screen reader leads over to the name.
 */
const WAY_UP = `<svg class="brand-way" role="img" aria-label="Up to the site of" width="14" height="14" viewBox="0 0 14 14" fill="currentColor"><path d="${ARROW_LEFT}"/></svg>`;

/**
 * The head of the list: the name of the repository, and an arrow in front of it where a site is above the Storybook.
 * A name too long for the list is cut, and whole for whoever points at it.
 */
export const brandTitle = (repository: string, isInSite: boolean): string => {
  const way = isInSite ? WAY_UP : '';

  return `${way}<span class="brand-name" title="${repository}">${repository}</span>`;
};

/**
 * How the head of the list looks. It shares its columns with the search field below it: the arrow stands over the
 * magnifier, and the name begins where the text of the field does. On a phone the field has 2 pixels more room round
 * the two, and so has the head. Without a way up the name stands in the first column.
 *
 * The rules reach the link and what holds it through what the shell puts into it, so they name nothing of Storybook's.
 * What holds it may be narrower than a long name, or that would push the settings out of the list.
 */
export const BRAND_STYLES = unindent`
  :has(> a > .brand-name) { min-inline-size: 0; }
  a:has(> .brand-name) { block-size: 2rem; border-radius: 6px; flex: 0 1 auto; gap: 7px; margin: 0 0 0 -8px; padding: 0 9px 0 8px; }
  a:has(> .brand-name):hover { background: var(--tint); }
  .brand-name { color: var(--ink); font-size: 1rem; font-weight: 600; letter-spacing: -0.015em; line-height: 1.5; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .brand-way { color: var(--muted); flex-shrink: 0; }
  a:hover > .brand-way { color: var(--ink); }
  @media (max-width: 599px) {
    a:has(> .brand-name) { padding-inline-start: 10px; }
  }
  @media (forced-colors: active) {
    .brand-way, a:hover > .brand-way { color: inherit; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .brand-way { transition: translate 150ms ease-out; }
    a:hover > .brand-way { translate: -2px; }
  }
`;
