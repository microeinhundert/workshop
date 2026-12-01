import { Array, Option, pipe, String } from 'effect';

/**
 * The address of each link of a page's HTML: the `href` of its anchors.
 */
const LINK = /<a\b[^>]*?\shref="(?<href>[^"]*)"/gu;

/**
 * The id of each element of a page's HTML, which a link's fragment can name.
 */
const ELEMENT_ID = /\sid="(?<id>[^"]*)"/gu;

/**
 * Text of an HTML attribute with the entities React writes read back as characters.
 */
const attributeText = (text: string) => {
  return pipe(text, String.replaceAll('&quot;', '"'), String.replaceAll('&#x27;', "'"), String.replaceAll('&lt;', '<'), String.replaceAll('&gt;', '>'), String.replaceAll('&amp;', '&'));
};

/**
 * The values of one named group of every match of a pattern in a page's HTML, entities read back.
 */
const groupValues = (html: string, pattern: RegExp, group: string) => {
  return pipe(
    html,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Option.toArray(Option.fromUndefinedOr(match.groups?.[group]));
    }),
    Array.map(attributeText),
  );
};

/**
 * A path below the base path without its trailing slash, as the pages are keyed.
 */
const pageKey = (path: string) => {
  return pipe(path, String.replace(/\/+$/u, ''));
};

/**
 * A fragment as the id it names: percent-decoded, or as written when it does not decode.
 */
const decodedFragment = (fragment: string) => {
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
};

/**
 * How a page is named in a report: its path, or the landing page's name for the empty one.
 */
const pageName = (key: string) => {
  return String.isEmpty(key) ? '(landing page)' : key;
};

/**
 * The page and heading a link names: the page's key (the linking page's own for a bare fragment) and its fragment;
 * none for a link that leaves the site.
 */
const linkTarget = (href: string, from: string, base: string) => {
  const [address = '', fragment = ''] = String.split(href, '#');
  const path = pipe(address, String.split('?'), Array.headNonEmpty);

  if (String.isEmpty(path)) {
    return Option.some({ fragment, page: from });
  }

  if (!pipe(path, String.startsWith(base)) && path !== pageKey(base)) {
    return Option.none();
  }

  return Option.some({ fragment, page: pageKey(pipe(path, String.slice(base.length))) });
};

/**
 * Every link of the built site that leads nowhere: to a page or file the site does not serve, or to a heading (an
 * element id) its page does not have. `pages` holds each page's HTML by its path below `base`, without a trailing
 * slash (the landing page is the empty path); `files` the paths of the other files the site serves. A link off the
 * site is not followed.
 */
export const brokenLinks = (pages: ReadonlyMap<string, string>, base: string, files: readonly string[]): readonly string[] => {
  const ids = new Map(
    Array.map(Array.fromIterable(pages), ([key, html]) => {
      return [key, groupValues(html, ELEMENT_ID, 'id')] as const;
    }),
  );

  return Array.flatMap(Array.fromIterable(pages), ([from, html]) => {
    return Array.flatMap(groupValues(html, LINK, 'href'), (href) => {
      return Option.match(linkTarget(href, from, base), {
        onNone: () => {
          return [];
        },
        onSome: ({ fragment, page }) => {
          const headings = ids.get(page);

          if (headings === undefined) {
            return Array.contains(files, page) ? [] : [`${pageName(from)} links ${href}: no such page`];
          }

          const id = decodedFragment(fragment);

          if (String.isEmpty(id) || Array.contains(headings, id)) {
            return [];
          }

          return [`${pageName(from)} links ${href}: ${pageName(page)} has no heading ${id}`];
        },
      });
    });
  });
};
