import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, pipe, Predicate, Result, String } from 'effect';
import type { Item } from 'fumadocs-core/page-tree';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { sectionsOf, tab } from '#tests/helpers/docs-tabs.ts';

/**
 * A page of the guides as a reader finds it: its title in the sidebar, and its address.
 */
interface GuidePage {
  readonly name: Item['name'];
  readonly url: string;
}

/**
 * The first page, above every section.
 */
const INTRODUCTION: GuidePage = {
  name: 'Introduction',
  url: '/docs',
};

/**
 * The first page of the section "Get started".
 */
const GET_STARTED: GuidePage = {
  name: 'Get started',
  url: '/docs/getting-started',
};

/**
 * The first page of the section "Look up".
 */
const COMMAND_LINE: GuidePage = {
  name: 'The command line',
  url: '/docs/command-line',
};

/**
 * The last pages of the section "Look up".
 */
const LAST_PAGES: readonly GuidePage[] = [
  {
    name: 'Glossary',
    url: '/docs/glossary',
  },
  {
    name: 'Troubleshooting',
    url: '/docs/troubleshooting',
  },
];

/**
 * The pages of the section "Configure" that a project has only where it has something to say in them.
 */
const CONFIGURE_PAGES: readonly GuidePage[] = [
  {
    name: 'The configuration',
    url: '/docs/configuration',
  },
  {
    name: 'Share one configuration',
    url: '/docs/configuration/share',
  },
];

/**
 * The address of the page on an extension of the reader's own, whose title names what the project calls one.
 */
const EXTENDING_URL = '/docs/extending';

/**
 * The parts the command line page begins with, as the anchors of their headings.
 */
const COMMAND_LINE_PARTS = ['#the-commands', '#the-flags', '#exit-codes'];

/**
 * A page of the sidebar as its title and its address alone.
 */
const guidePage = ({ name, url }: Item): GuidePage => {
  return {
    name,
    url,
  };
};

/**
 * The guides' sections, each with its name and its pages.
 */
const guideSections = () => {
  return Array.map(sectionsOf(tab('Guides')), ({ name, pages }) => {
    return {
      name,
      pages: Array.map(pages, guidePage),
    };
  });
};

/**
 * The guides' section at the given place, counted from the end where the place is below zero.
 */
const sectionAt = (place: number) => {
  return Option.getOrThrow(Option.fromNullishOr(guideSections().at(place)));
};

/**
 * The guides' pages in the order of the sidebar.
 */
const guidePages = () => {
  return Array.flatMap(guideSections(), ({ pages }) => {
    return pages;
  });
};

/**
 * Whether a page's title says that it is about an extension of the reader's own.
 */
const isNamedAsExtending = ({ name }: GuidePage) => {
  return Predicate.isString(name) && pipe(name, String.startsWith('Write your own '));
};

/**
 * Registers the checks of what the guides of every project share, so a reader who knows the docs of one project finds
 * the same pages at the same places in the next: the titles, the addresses and the order of the pages and sections that
 * several projects have, and the parts of the command line page. What a project adds between them is its own.
 */
export const sharedGuidesSuite = () => {
  describe('What the guides of every project share', () => {
    it('has the introduction alone above every section', () => {
      assert.deepStrictEqual(sectionAt(0), {
        name: '',
        pages: [INTRODUCTION],
      });
    });

    it('begins with the section "Get started" and the page of that name', () => {
      const first = sectionAt(1);

      assert.strictEqual(first.name, 'Get started');
      assert.deepStrictEqual(Array.take(first.pages, 1), [GET_STARTED]);
    });

    it('ends with the section "Look up", from the command line to the glossary and troubleshooting', () => {
      const last = sectionAt(-1);

      assert.strictEqual(last.name, 'Look up');
      assert.deepStrictEqual(Array.take(last.pages, 1), [COMMAND_LINE]);
      assert.deepStrictEqual(Array.takeRight(last.pages, 2), LAST_PAGES);
    });

    it('has a section "Configure" right before "Look up" where it has one', () => {
      const fromConfigure = pipe(
        guideSections(),
        Array.map(({ name }) => {
          return name;
        }),
        Array.dropWhile((name) => {
          return name !== 'Configure';
        }),
      );

      assert.include([0, 2], fromConfigure.length);
    });

    it('gives the configuration the same title and address as every project does', () => {
      const misnamed = Array.filter(guidePages(), ({ name, url }) => {
        return Array.some(CONFIGURE_PAGES, (shared) => {
          return (shared.name === name) !== (shared.url === url);
        });
      });

      assert.deepStrictEqual(misnamed, []);
    });

    it('begins the title of the page on an extension with "Write your own"', () => {
      const misnamed = Array.filter(guidePages(), (page) => {
        return isNamedAsExtending(page) !== (page.url === EXTENDING_URL);
      });

      assert.deepStrictEqual(misnamed, []);
    });

    it.effect('begins the command line page with the commands, the flags and the exit codes', () => {
      return Effect.gen(function* () {
        const page = Option.getOrThrow(Option.fromNullishOr(docsSource.getPage(['command-line'])));

        const { toc } = yield* Effect.promise(() => {
          return page.data.load();
        });

        const anchors = Array.filterMap(toc, ({ depth, url }) => {
          if (depth !== 2) {
            return Result.failVoid;
          }

          return Result.succeed(url);
        });

        assert.deepStrictEqual(Array.take(anchors, COMMAND_LINE_PARTS.length), COMMAND_LINE_PARTS);
      });
    });
  });
};
