import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Option, Path } from 'effect';

import { recordSourcesAtStart, takeRecordedSources } from '#src/app/vite/source-record-plugin.ts';
import { SHELL_SOURCES, SOURCE_HASHES_FILE } from '#src/shared/model/site-sources.ts';
import { builtSiteOf, selectPagePaths } from '#tests/helpers/built-site.ts';

/**
 * The docs app of the project `atlas`, below the repository's root.
 */
const APP = 'projects/atlas/apps/docs';

/**
 * A repository with the docs app of the project `atlas`, built: its page, its example, its own source and one of the
 * docs shell, the built site, and the record of the sources a build writes beside it.
 */
const builtRepository = Effect.fn('builtRepository')(function* () {
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    [`${APP}/content/page.mdx`]: '# Page',
    [`${APP}/dist/pages/index.html`]: '<html/>',
    [`${APP}/examples/config.ts`]: 'export {};',
    [`${APP}/src/app/contribution.ts`]: 'export {};',
    'apps/docs/src/app/app.css': 'body {}',
  });

  const app = path.join(root, APP);

  yield* recordSourcesAtStart(app);
  yield* takeRecordedSources(app, path.join(app, 'dist', SOURCE_HASHES_FILE));

  return {
    app,
    root,
  };
});

layer(NodeServices.layer)('built-site', (it) => {
  it.effect('fails with the command that builds the site when the app has none', () => {
    return Effect.gen(function* () {
      const app = yield* temporaryDirectory();

      const failure = yield* Effect.flip(builtSiteOf(app));

      assert.strictEqual(failure._tag, 'SiteNotBuilt');
      assert.include(failure.message, `${app}/dist/pages`);
      assert.include(failure.message, 'npm run build');
      assert.include(failure.message, '...@microeinhundert/docs');
    });
  });

  it.effect('gives the folder of the built site below the docs app, one without an index page too, which is no site to compare', () => {
    return Effect.gen(function* () {
      const app = yield* temporaryDirectory({
        'dist/pages/404.html': '<html/>',
      });

      const site = yield* builtSiteOf(app);

      assert.strictEqual(site, `${app}/dist/pages`);
    });
  });

  it.effect.each([
    {
      file: `${APP}/content/page.mdx`,
      named: '(content/page.mdx differs',
    },
    {
      file: `${APP}/examples/config.ts`,
      named: '(examples/config.ts differs',
    },
    {
      file: `${APP}/src/app/contribution.ts`,
      named: '(src/app/contribution.ts differs',
    },
    { file: 'apps/docs/src/app/app.css', named: '(apps/docs/src/app/app.css differs' },
  ])('fails with the command that rebuilds the site when $file changed since the build, naming it', ({ file, named }) => {
    return Effect.gen(function* () {
      const { app, root } = yield* builtRepository();

      yield* writeFiles(root, {
        [file]: 'edited',
      });

      const failure = yield* Effect.flip(builtSiteOf(app));

      assert.strictEqual(failure._tag, 'SiteNotBuilt');
      assert.include(failure.message, 'older than');
      assert.include(failure.message, named);
      assert.include(failure.message, 'npm run build');
    });
  });

  it.effect('fails when the build recorded nothing it was built from, as a build of before the record is', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { app } = yield* builtRepository();

      yield* fileSystem.remove(path.join(app, 'dist', SOURCE_HASHES_FILE));

      const failure = yield* Effect.flip(builtSiteOf(app));

      assert.include(failure.message, 'records no hashes of the files it is built from');
      assert.include(failure.message, 'npm run build');
    });
  });

  it.effect('passes a build whose sources are newer by their times but not by their content, as a restored build beside a fresh checkout is', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { app } = yield* builtRepository();

      yield* fileSystem.utimes(path.join(app, 'dist', 'pages', 'index.html'), 1000, 1000);
      yield* fileSystem.utimes(path.join(app, 'content', 'page.mdx'), 2000, 2000);

      yield* builtSiteOf(app);
    });
  });

  it.effect("passes a build after a dev server wrote its route typings into the app's source", () => {
    return Effect.gen(function* () {
      const { app } = yield* builtRepository();

      yield* writeFiles(app, {
        'src/app/http/+types/sitemap.ts': 'export {};',
      });

      yield* builtSiteOf(app);
    });
  });

  it.effect('compares a site with the source of this docs shell, where the shell is', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const shell = path.resolve(import.meta.dirname, '..', '..');

      assert.strictEqual(path.resolve(shell, '..', '..', SHELL_SOURCES), path.join(shell, 'src'));
    });
  });

  it.effect('keeps every page when no filter is set, and says so', () => {
    return Effect.gen(function* () {
      const selected = yield* selectPagePaths(['', 'docs/a', 'docs/b'], Option.none());

      assert.deepStrictEqual(selected, {
        complete: true,
        paths: ['', 'docs/a', 'docs/b'],
      });
    });
  });

  it.effect('keeps the pages whose path holds an entry of the comma-separated filter, and says the run is partial', () => {
    return Effect.gen(function* () {
      const selected = yield* selectPagePaths(['', 'docs/guides/a', 'docs/guides/b', 'docs/reference/c'], Option.some('guides/a, reference'));

      assert.deepStrictEqual(selected, {
        complete: false,
        paths: ['docs/guides/a', 'docs/reference/c'],
      });
    });
  });

  it.effect('fails naming the filter when it matches no page, so a typo cannot pass a run that checked nothing', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(selectPagePaths(['docs/a', 'docs/b'], Option.some('nope')));

      assert.strictEqual(failure._tag, 'PageFilterMatchesNothing');
      assert.include(failure.message, 'DOCS_PAGES=nope');
      assert.include(failure.message, '`docs/a`, `docs/b`');
    });
  });
});
