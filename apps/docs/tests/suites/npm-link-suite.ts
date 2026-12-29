import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, pipe, String } from 'effect';
import { RELEASE } from 'virtual:docs-site';

import { isReleased } from '#src/shared/model/covered-release.ts';
import { pagePaths } from '#tests/helpers/page-paths.ts';
import { builtSiteLayer, servedText } from '#tests/helpers/served-site.ts';

/**
 * The opening tag of each link in a page's HTML.
 */
const LINK_TAG = /<a [^>]*>/gu;

/**
 * The address of a link whose accessible name is a package's name and "on npm", as the layout's is; none for any other
 * link, one to npm in a page's text included.
 */
const npmPageLinked = (tag: string) => {
  if (!/aria-label="[^"]* on npm"/u.test(tag)) {
    return Option.none();
  }

  return pipe(
    tag,
    String.match(/href="(?<url>[^"]*)"/u),
    Option.flatMapNullishOr((match) => {
      return match.groups?.url;
    }),
  );
};

/**
 * The addresses a page's layout links as the package's page on npm, each once.
 */
const npmPagesLinked = (html: string) => {
  return pipe(
    html,
    String.matchAll(LINK_TAG),
    Array.fromIterable,
    Array.flatMap(([tag]) => {
      return Option.toArray(npmPageLinked(tag));
    }),
    Array.dedupe,
  );
};

/**
 * Registers the suite that finds the link to the package's page on npm in the layout of every page of the built site.
 */
export const npmLinkSuite = () => {
  layer(builtSiteLayer)('The link to npm in the site built for GitHub Pages', (it) => {
    it.effect('leads to the package from the landing page and every docs page, and is on none for a project without a released package', () => {
      return Effect.gen(function* () {
        const expected = pipe(
          Option.fromUndefinedOr(RELEASE),
          Option.filter(isReleased),
          Option.map((release) => {
            return `https://www.npmjs.com/package/${release.package}`;
          }),
          Option.toArray,
        );

        const paths = pagePaths();

        const linked = yield* Effect.forEach(
          paths,
          Effect.fnUntraced(function* (path) {
            const html = yield* servedText(path);

            return {
              npmPages: npmPagesLinked(html),
              path,
            };
          }),
          {
            concurrency: 4,
          },
        );

        assert.deepStrictEqual(
          linked,
          Array.map(paths, (path) => {
            return {
              npmPages: expected,
              path,
            };
          }),
        );
      });
    });
  });
};
