import { Array, String } from 'effect';
import type { MetaDescriptor } from 'react-router';
import { DOCS_TITLE, SITE_URL, SOCIAL_CARD_ALT } from 'virtual:docs-site';

import { SOCIAL_CARD_HEIGHT, SOCIAL_CARD_PATH, SOCIAL_CARD_WIDTH } from '#src/shared/model/site-paths.ts';

/**
 * What a page says about itself: its title, its description and its path below the site's base (the landing page's is
 * empty).
 */
export interface PageSummary {
  readonly description: string;
  readonly path: string;
  readonly title: string;
}

/**
 * The absolute URL of a page from its path below the site's base.
 */
const pageUrl = (path: string) => {
  return String.concat(SITE_URL, path);
};

/**
 * The tags of the social card every page's link preview shows, as a large card: its absolute URL, size and what it
 * shows.
 */
const SOCIAL_CARD_TAGS: readonly MetaDescriptor[] = [
  {
    content: pageUrl(SOCIAL_CARD_PATH),
    property: 'og:image',
  },
  {
    content: `${SOCIAL_CARD_WIDTH}`,
    property: 'og:image:width',
  },
  {
    content: `${SOCIAL_CARD_HEIGHT}`,
    property: 'og:image:height',
  },
  {
    content: SOCIAL_CARD_ALT,
    property: 'og:image:alt',
  },
  {
    content: 'summary_large_image',
    name: 'twitter:card',
  },
];

/**
 * The Open Graph and card tags a link preview reads: the page's title, description and URL, the site's name, whether
 * it is the site itself or one of its articles, and the social card.
 */
const previewTags = ({ description, path, title }: PageSummary): readonly MetaDescriptor[] => {
  return [
    {
      content: title,
      property: 'og:title',
    },
    {
      content: description,
      property: 'og:description',
    },
    {
      content: pageUrl(path),
      property: 'og:url',
    },
    {
      content: DOCS_TITLE,
      property: 'og:site_name',
    },
    {
      content: String.isEmpty(path) ? 'website' : 'article',
      property: 'og:type',
    },
    ...SOCIAL_CARD_TAGS,
  ];
};

/**
 * The tags of a page's head: its title (after the site's name, or the name alone on the landing page), its description,
 * the tags a link preview reads, and its canonical URL on GitHub Pages.
 */
export const pageMeta = (summary: PageSummary): readonly MetaDescriptor[] => {
  return [
    {
      title: String.isEmpty(summary.path) ? summary.title : `${summary.title} | ${DOCS_TITLE}`,
    },
    {
      content: summary.description,
      name: 'description',
    },
    ...previewTags(summary),
    {
      href: pageUrl(summary.path),
      rel: 'canonical',
      tagName: 'link',
    },
  ];
};

/**
 * The title of the page for an address without a page.
 */
export const NOT_FOUND_TITLE = `Not found | ${DOCS_TITLE}`;

/**
 * The title of the page in place of one that failed to load.
 */
export const NOT_LOADED_TITLE = `Not loaded | ${DOCS_TITLE}`;

/**
 * The sitemap of the given pages, by their paths below the site's base, for search engines.
 */
export const sitemap = (paths: readonly string[]) => {
  const entries = Array.map(paths, (path) => {
    return `<url><loc>${pageUrl(path)}</loc></url>\n`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Array.join(entries, '')}</urlset>\n`;
};
