import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

import { PageWithoutHead } from '#src/app/cli/assemble-failures.ts';
import { assemble } from '#src/app/cli/assemble.ts';
import { writeSitePart, writeSitePartBuild } from '#tests/helpers/fixture-site-part.ts';
import { builtApp, FIXTURE_BASE, fixtureWorkspace } from '#tests/helpers/fixture-workspace.ts';

/**
 * A page as a build writes it, with its character encoding named first.
 */
const PAGE = '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"/><title>A page</title></head><body><header>A page</header></body></html>';

/**
 * A page whose head starts with a script and has an attribute, below a comment that names a head, much as Storybook
 * writes its frame.
 */
const FRAME = '<!doctype html>\n<!-- The <head> of a frame -->\n<html lang="en">\n  <head data-frame="story"><script type="module" src="./mocker.js"></script>\n<title>Storybook</title></head><body></body></html>';

/**
 * A head that starts with the tag that keeps its page out of search engines.
 */
const KEPT_OUT = /<head(?: [^>]*)?><meta name="robots" content="noindex">/u;

/**
 * The comments of a page, whose tags a search engine does not read.
 */
const COMMENTS = /<!--.*?-->/gsu;

/**
 * The HTML files of a deployment, and those of them whose head does not keep them out of search engines.
 */
const htmlFiles = Effect.fn('htmlFiles')(function* (out: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const files = yield* fileSystem.glob('**/*.html', {
    root: out,
  });

  const open = yield* Effect.filter(
    files,
    (file) => {
      return Effect.map(fileSystem.readFileString(path.join(out, file)), (html) => {
        return !KEPT_OUT.test(pipe(html, String.replaceAll(COMMENTS, '')));
      });
    },
    {
      concurrency: 1,
    },
  );

  return {
    files: Array.sort(files, String.Order),
    open,
  };
});

layer(NodeServices.layer)('The pages of the deployment, for search engines', (it) => {
  it.effect('are all kept out: the first page, every page of a sub-site and of the Storybook, its frame and the pages for a missing path', () => {
    return Effect.gen(function* () {
      const { out, root } = yield* fixtureWorkspace([builtApp('alpha', 'Alpha')]);

      yield* writeSitePart(root, 'storybook', 'storybook');
      yield* writeSitePartBuild(root, 'storybook');
      yield* writeFiles(root, {
        'apps/storybook/dist/pages/iframe.html': FRAME,
        'projects/alpha/apps/docs/dist/pages/404.html': PAGE,
        'projects/alpha/apps/docs/dist/pages/docs/guides/first-steps/index.html': PAGE,
      });
      yield* assemble(root, out, FIXTURE_BASE);

      const { files, open } = yield* htmlFiles(out);

      assert.deepStrictEqual(files, ['404.html', 'alpha/404.html', 'alpha/docs/guides/first-steps/index.html', 'alpha/index.html', 'index.html', 'storybook/iframe.html', 'storybook/index.html']);
      assert.deepStrictEqual(open, []);
    });
  });

  it.effect('keep everything else they hold', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { out, root } = yield* fixtureWorkspace([builtApp('alpha', 'Alpha')]);

      yield* writeFiles(root, {
        'projects/alpha/apps/docs/dist/pages/docs/index.html': PAGE,
      });
      yield* assemble(root, out, FIXTURE_BASE);

      const page = yield* fileSystem.readFileString(path.join(out, 'alpha', 'docs', 'index.html'));

      assert.strictEqual(pipe(page, String.replace('<meta name="robots" content="noindex">', '')), PAGE);
    });
  });

  it.effect('stop the assembly where one has no head to say it in, naming the page', () => {
    return Effect.gen(function* () {
      const { out, root } = yield* fixtureWorkspace([builtApp('alpha', 'Alpha')]);

      yield* writeFiles(root, {
        'projects/alpha/apps/docs/dist/pages/bare.html': '<p>A page</p>',
      });

      const failure = yield* Effect.flip(assemble(root, out, FIXTURE_BASE));

      assert.instanceOf(failure, PageWithoutHead);
      assert.include(failure.message, 'alpha/bare.html');
    });
  });
});
