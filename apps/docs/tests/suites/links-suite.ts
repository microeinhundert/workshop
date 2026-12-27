import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, Record, String } from 'effect';
import { SITE_BASE } from 'virtual:docs-site';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { brokenLinks, type BuiltPage } from '#src/shared/model/site-links.ts';
import { BUILT_SITE } from '#src/shared/model/site-sources.ts';
import { builtSite } from '#tests/helpers/built-site.ts';

/**
 * A link to an outside AI tool, which a page would hand itself to as a prompt (fumadocs' "Open in…" menu links Scira,
 * ChatGPT, Claude and Cursor, and other menus T3 Chat or Perplexity): the tool's host at the start of an absolute URL.
 */
const OUTSIDE_AI_TOOL = /https?:\/\/(?:www\.)?(?<host>chatgpt\.com|chat\.openai\.com|claude\.ai|scira\.ai|cursor\.com|t3\.chat|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com|grok\.com|chat\.mistral\.ai|chat\.deepseek\.com|v0\.dev)(?![\w.-])/gu;

/**
 * A script of the site's assets a page or another script loads: below the base path from the HTML, beside it from a
 * script.
 */
const SCRIPT = new RegExp(`["'](?:\\./|${RegExp.escape(SITE_BASE)}assets/)(?<file>[\\w.-]+\\.js)["']`, 'gu');

/**
 * The folder of the site's assets, below the base path.
 */
const ASSETS = 'assets/';

/**
 * The values of one named group of every match of a pattern in a text.
 */
const groupValues = (text: string, pattern: RegExp, group: string) => {
  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Option.toArray(Option.fromUndefinedOr(match.groups?.[group]));
    }),
    Array.dedupe,
  );
};

/**
 * The text of each script the site serves, by its path below the base path.
 */
type Scripts = {
  readonly [File in string]: string;
};

/**
 * Text a page runs or shows, and where it comes from: its HTML or one of its scripts.
 */
interface PageSource {
  readonly source: string;
  readonly text: string;
}

/**
 * The text of one script the site serves, empty when it serves none at that path.
 */
const scriptText = (scripts: Scripts, file: string) => {
  return Option.getOrElse(Record.get(scripts, file), Function.constant(String.empty));
};

/**
 * The assets a page's HTML or a script loads directly, by their path below the base path.
 */
const loadedScripts = (text: string) => {
  return Array.map(groupValues(text, SCRIPT, 'file'), (file) => {
    return String.concat(ASSETS, file);
  });
};

/**
 * Every script a page runs: those it loads, and those they load in turn, eagerly or lazily.
 */
const reachableScripts = (scripts: Scripts, pending: readonly string[], seen: readonly string[]): readonly string[] => {
  return Array.match(pending, {
    onEmpty: Function.constant(seen),
    onNonEmpty: ([next, ...rest]) => {
      if (Array.contains(seen, next)) {
        return reachableScripts(scripts, rest, seen);
      }

      const loaded = loadedScripts(scriptText(scripts, next));

      return reachableScripts(scripts, Array.appendAll(rest, loaded), Array.append(seen, next));
    },
  });
};

/**
 * Each link to an outside AI tool a page carries, in its HTML or in a script it runs, which a menu or a popover would
 * render once opened: the page, where the link is and the tool's host.
 */
const outsideAiToolLinks = (pages: readonly BuiltPage[], scripts: Scripts) => {
  return Array.flatMap(pages, (page) => {
    const html: PageSource = {
      source: 'HTML',
      text: page.html,
    };

    const sources = Array.prepend(
      Array.map(reachableScripts(scripts, loadedScripts(page.html), []), (file): PageSource => {
        return {
          source: file,
          text: scriptText(scripts, file),
        };
      }),
      html,
    );

    return Array.flatMap(sources, ({ source, text }) => {
      return Array.map(groupValues(text, OUTSIDE_AI_TOOL, 'host'), (host) => {
        return `/${page.path}: ${source} links to ${host}`;
      });
    });
  });
};

/**
 * The scripts the site serves, by their path below the base path.
 */
const servedScripts = Effect.fn('servedScripts')(function* (files: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const scripts = Array.filter(files, (file) => {
    return pipe(file, String.startsWith(ASSETS)) && pipe(file, String.endsWith('.js'));
  });

  const texts = yield* Effect.forEach(
    scripts,
    (file) => {
      return fileSystem.readFileString(path.join(BUILT_SITE, file));
    },
    {
      concurrency: 8,
    },
  );

  const byFile: Scripts = Record.fromEntries(Array.zip(scripts, texts));

  return byFile;
});

/**
 * Registers the suite that follows every link of the built sub-site and looks for links to outside AI tools: every page
 * the docs source lists must be built.
 */
export const linksSuite = () => {
  layer(NodeServices.layer)('The links of the built site', (it) => {
    it.effect('lead to a page or file the site serves, and to a heading that page has, on every page', () => {
      return Effect.gen(function* () {
        const { files, pages } = yield* builtSite;

        assert.isAtLeast(pages.length, docsSource.getPages().length);
        assert.deepStrictEqual(brokenLinks(pages, SITE_BASE, files), []);
      });
    });

    it.effect('lead to no outside AI tool, in the HTML or in any script of any page', () => {
      return Effect.gen(function* () {
        const { files, pages } = yield* builtSite;
        const scripts = yield* servedScripts(files);

        assert.isAbove(Record.size(scripts), 10);
        assert.deepStrictEqual(outsideAiToolLinks(pages, scripts), []);
      });
    });
  });
};
