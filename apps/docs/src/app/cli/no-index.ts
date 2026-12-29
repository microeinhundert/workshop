import { Effect, FileSystem, Path, pipe, String } from 'effect';

import { PageWithoutHead } from '#src/app/cli/assemble-failures.ts';

/**
 * How many pages are read and written at once.
 */
const PAGES_AT_ONCE = 8;

/**
 * A page up to the start of its head, which every page of a build has. Only what may stand before a head is passed
 * over, so a head that a comment names is not taken for the page's own.
 */
const HEAD_START = /^(?:\s|<!--.*?-->|<!doctype[^>]*>|<html(?:\s[^>]*)?>)*<head(?:\s[^>]*)?>/isu;

/**
 * What tells a search engine that reads a page to list it nowhere. Pages sets no headers of our own, and a rule against
 * reading the pages at all would hide this from it, so an address found elsewhere could still be listed.
 */
const NO_INDEX = '<meta name="robots" content="noindex">';

/**
 * Writes the tag at the start of the head of one page, given by its path below the deployment.
 */
const keepPageOut = Effect.fn('keepPageOut')(function* (out: string, page: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(out, page);
  const html = yield* fileSystem.readFileString(file);

  if (!HEAD_START.test(html)) {
    return yield* PageWithoutHead.make({
      message: `${page} has no <head> to keep it out of search engines in: have its build write one.`,
    });
  }

  yield* fileSystem.writeFileString(file, pipe(html, String.replace(HEAD_START, `$&${NO_INDEX}`)));
});

/**
 * Keeps every page of the assembled deployment out of search engines: each `.html` file below `out`, whoever built it
 * (a sub-site built from the commit of an older release, the Storybook and its frame, the pages for a path with no
 * file). Fails for one without a head, naming it, so none is deployed that could be listed.
 */
export const keepOutOfSearch = Effect.fn('keepOutOfSearch')(function* (out: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const pages = yield* fileSystem.glob('**/*.html', {
    root: out,
  });

  yield* Effect.forEach(
    pages,
    (page) => {
      return keepPageOut(out, page);
    },
    {
      concurrency: PAGES_AT_ONCE,
      discard: true,
    },
  );
});
