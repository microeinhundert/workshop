import { Array, Function, Option, pipe, Record, String } from 'effect';

/**
 * A page of the built site: its path below the base path, without a trailing slash (the landing page's is empty), and
 * its HTML.
 */
export interface BuiltPage {
  readonly html: string;
  readonly path: string;
}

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
 * A path below the base path without its trailing slashes, as the pages are keyed.
 */
const pageKey = (path: string) => {
  return pipe(path, String.replace(/\/+$/u, ''));
};

/**
 * A fragment percent-decoded, none when it does not decode.
 */
const decodeFragment = Option.liftThrowable(decodeURIComponent);

/**
 * A fragment as the id it names: percent-decoded, or as written when it does not decode.
 */
const decodedFragment = (fragment: string) => {
  return Option.getOrElse(decodeFragment(fragment), Function.constant(fragment));
};

/**
 * How a page is named in a report: its path, or the landing page's name for the empty one.
 */
const pageName = (key: string) => {
  if (String.isEmpty(key)) {
    return '(landing page)';
  }

  return key;
};

/**
 * The page and heading a link names: the page's key and its fragment.
 */
interface LinkTarget {
  readonly fragment: string;
  readonly page: string;
}

/**
 * The page and heading a link names, the linking page's own for a bare fragment; none for a link that leaves the site.
 */
const linkTarget = (href: string, from: string, base: string): Option.Option<LinkTarget> => {
  const [address, ...fragments] = String.split(href, '#');
  const path = pipe(address, String.split('?'), Array.headNonEmpty);
  const fragment = Array.join(fragments, '#');

  if (String.isEmpty(path)) {
    return Option.some({
      fragment,
      page: from,
    });
  }

  if (!pipe(path, String.startsWith(base)) && path !== pageKey(base)) {
    return Option.none();
  }

  return Option.some({
    fragment,
    page: pageKey(pipe(path, String.slice(base.length))),
  });
};

/**
 * What is wrong with one link, given the ids of every page by its key and the other files the site serves: no such
 * page or file, or no such heading on its page; nothing for a link that leads somewhere.
 */
const linkProblem = (ids: { readonly [page: string]: readonly string[] }, files: readonly string[], from: string) => {
  return (href: string, target: LinkTarget): readonly string[] => {
    const headings = Record.get(ids, target.page);

    if (Option.isNone(headings)) {
      if (Array.contains(files, target.page)) {
        return [];
      }

      return [`${pageName(from)} links ${href}: no such page`];
    }

    const id = decodedFragment(target.fragment);

    if (String.isEmpty(id) || Array.contains(headings.value, id)) {
      return [];
    }

    return [`${pageName(from)} links ${href}: ${pageName(target.page)} has no heading ${id}`];
  };
};

/**
 * Every link of the built site that leads nowhere: to a page or file the site does not serve, or to a heading (an
 * element id) its page does not have. `files` holds the paths, below `base`, of the files the site serves besides its
 * pages. A link off the site is not followed.
 */
export const brokenLinks = (pages: readonly BuiltPage[], base: string, files: readonly string[]): readonly string[] => {
  const ids = Record.fromEntries(
    Array.map(pages, (page) => {
      return [page.path, groupValues(page.html, ELEMENT_ID, 'id')];
    }),
  );

  return Array.flatMap(pages, (page) => {
    const problem = linkProblem(ids, files, page.path);

    return Array.flatMap(groupValues(page.html, LINK, 'href'), (href) => {
      return Option.match(linkTarget(href, page.path, base), {
        onNone: Function.constant(Array.empty<string>()),
        onSome: (target) => {
          return problem(href, target);
        },
      });
    });
  });
};
