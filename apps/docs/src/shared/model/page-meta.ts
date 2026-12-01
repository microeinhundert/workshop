import { Array, String } from 'effect';
import type { MetaDescriptor } from 'react-router';

import { DOCS_TITLE, SITE_URL } from '#src/shared/model/docs-site.ts';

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
 * The Open Graph and card tags a link preview reads: the page's title, description and URL, the site's name, and
 * whether it is the site itself or one of its articles.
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
    {
      content: 'summary',
      name: 'twitter:card',
    },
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
 * The sitemap of the given pages, by their paths below the site's base, for search engines.
 */
export const sitemap = (paths: readonly string[]) => {
  const entries = Array.map(paths, (path) => {
    return `<url><loc>${pageUrl(path)}</loc></url>\n`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Array.join(entries, '')}</urlset>\n`;
};
