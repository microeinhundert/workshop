import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';

import { SitePartNotReady, SitePathTaken } from '#src/app/cli/assemble-failures.ts';
import { assemble } from '#src/app/cli/assemble.ts';
import { PAGES_ORIGIN } from '#src/app/vite/site-location.ts';
import { PART_SOURCE_FILE, writeSitePart, writeSitePartBuild } from '#tests/helpers/fixture-site-part.ts';
import { builtApp, FIXTURE_BASE, fixtureWorkspace } from '#tests/helpers/fixture-workspace.ts';

/**
 * A fixture workspace of one documented project and a shared app that is a part of the site at the given path, built.
 */
const workspaceWithPart = Effect.fn('workspaceWithPart')(function* (path: string) {
  const { out, root } = yield* fixtureWorkspace([builtApp('alpha', 'Alpha')]);

  yield* writeSitePart(root, 'catalogue', path);
  yield* writeSitePartBuild(root, 'catalogue');

  return {
    out,
    root,
  };
});

layer(NodeServices.layer)('A shared app that is a part of the site', (it) => {
  it.effect('is served below its path, and listed apart from the projects on the first page and in the index for agents', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { out, root } = yield* workspaceWithPart('catalogue');

      const assembled = yield* assemble(root, out, FIXTURE_BASE);
      const page = yield* fileSystem.readFileString(path.join(out, 'catalogue', 'index.html'));
      const landing = yield* fileSystem.readFileString(path.join(out, 'index.html'));
      const llms = yield* fileSystem.readFileString(path.join(out, 'llms.txt'));
      const sitemap = yield* fileSystem.readFileString(path.join(out, 'sitemap.xml'));

      assert.deepStrictEqual(assembled, ['alpha', 'catalogue']);
      assert.strictEqual(page, '<html>Catalogue</html>');
      assert.include(landing, '1 project<');
      assert.include(landing, '<a class="entry" href="/fixture-base/catalogue/">');
      assert.include(landing, 'Every part &amp; its states');
      assert.notInclude(landing, 'catalogue/llms.txt');
      assert.include(llms, `- [Catalogue](${PAGES_ORIGIN}/fixture-base/catalogue/): Every part & its states`);
      assert.notInclude(sitemap, 'catalogue');
    });
  });

  it.effect('leaves no heading for such parts where there is none', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { out, root } = yield* fixtureWorkspace([builtApp('alpha', 'Alpha')]);

      yield* assemble(root, out, FIXTURE_BASE);
      const landing = yield* fileSystem.readFileString(path.join(out, 'index.html'));
      const llms = yield* fileSystem.readFileString(path.join(out, 'llms.txt'));

      assert.notInclude(landing, 'Across the projects');
      assert.notInclude(llms, 'Across the projects');
    });
  });

  it.effect('stops the assembly while it is not built, naming what builds it', () => {
    return Effect.gen(function* () {
      const { out, root } = yield* fixtureWorkspace([builtApp('alpha', 'Alpha')]);

      yield* writeSitePart(root, 'catalogue', 'catalogue');
      const failure = yield* Effect.flip(assemble(root, out, FIXTURE_BASE));

      assert.instanceOf(failure, SitePartNotReady);
      assert.include(failure.message, 'apps/catalogue');
      assert.include(failure.message, 'npm run build');
    });
  });

  it.effect('stops the assembly when a file it was built from has changed since, naming the file', () => {
    return Effect.gen(function* () {
      const { out, root } = yield* workspaceWithPart('catalogue');

      yield* writeFiles(root, {
        [PART_SOURCE_FILE]: 'export const part = 2;\n',
      });
      const failure = yield* Effect.flip(assemble(root, out, FIXTURE_BASE));

      assert.instanceOf(failure, SitePartNotReady);
      assert.include(failure.message, PART_SOURCE_FILE);
    });
  });

  it.effect.each([
    {
      path: 'without-docs',
      taker: 'a project, with docs or without',
    },
    {
      path: 'fonts',
      taker: "the root pages' typeface",
    },
  ])('stops the assembly at the path of $taker', ({ path }) => {
    return Effect.gen(function* () {
      const { out, root } = yield* workspaceWithPart(path);
      const failure = yield* Effect.flip(assemble(root, out, FIXTURE_BASE));

      assert.instanceOf(failure, SitePathTaken);
      assert.include(failure.message, `/${path}/`);
    });
  });

  it.effect('stops the assembly at the path of another part', () => {
    return Effect.gen(function* () {
      const { out, root } = yield* workspaceWithPart('catalogue');

      yield* writeSitePart(root, 'second', 'catalogue');
      yield* writeSitePartBuild(root, 'second');
      const failure = yield* Effect.flip(assemble(root, out, FIXTURE_BASE));

      assert.instanceOf(failure, SitePathTaken);
      assert.include(failure.message, '/catalogue/');
    });
  });
});
