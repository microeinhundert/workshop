import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Fiber, FileSystem, Option, Path } from 'effect';

import { docsBuild } from '#src/app/vite/react-router-site.ts';
import { changedSinceBuild } from '#src/shared/lib/source-hashes.ts';
import { SOURCE_HASHES_FILE } from '#src/shared/model/site-sources.ts';
import { PROFILE } from '#tests/fixtures/projects/fixture/apps/docs/src/shared/model/profile.ts';

/**
 * Writes a file with its text, and the folders above it.
 */
const writeText = Effect.fn('writeText')(function* (file: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(path.dirname(file), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(file, text);
});

/**
 * The docs app of a project `atlas` in a folder of its own, with one page and with the browser build React Router
 * leaves in `dist/client/` for the base path `/fixture-base/`: the folder of the app and the file of the page.
 */
const builtApp = Effect.fn('builtApp')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const directory = path.join(folder, 'projects', 'atlas', 'apps', 'docs');
  const client = path.join(directory, 'dist', 'client');
  const page = path.join(directory, 'content', 'docs', 'index.mdx');

  yield* writeText(page, '# As the build reads it');
  yield* writeText(path.join(client, 'fixture-base', 'atlas', 'index.html'), '<html/>');
  yield* writeText(path.join(client, 'assets', 'entry.js'), '');
  yield* writeText(path.join(client, 'index.html'), '<html/>');

  return {
    directory,
    page,
  };
});

/**
 * The first source of a docs app that differs from what its build recorded, none when the record matches.
 */
const changedSource = Effect.fn('changedSource')(function* (directory: string) {
  const path = yield* Path.Path;

  return yield* changedSinceBuild(path.join(directory, 'dist', SOURCE_HASHES_FILE), [path.join(directory, 'content'), path.join(directory, 'examples')]);
});

layer(NodeServices.layer)("The end of a docs app's build", (it) => {
  it.effect('records the sources the build was made from, so a build of unchanged pages counts as current', () => {
    return Effect.gen(function* () {
      const { directory } = yield* builtApp();

      const build = docsBuild({
        basePath: '/fixture-base/',
        directory,
        profile: PROFILE,
      });

      yield* Effect.tryPromise(build.end);

      const changed = yield* changedSource(directory);

      assert.deepStrictEqual(changed, Option.none());
    });
  });

  it.effect('records a page as the build read it, so a page edited while the build ran counts as changed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { directory, page } = yield* builtApp();

      const build = docsBuild({
        basePath: '/fixture-base/',
        directory,
        profile: PROFILE,
      });

      yield* Fiber.await(build.sources);
      yield* fileSystem.writeFileString(page, '# Edited while the build ran');
      yield* Effect.tryPromise(build.end);

      const changed = yield* changedSource(directory);

      assert.deepStrictEqual(changed, Option.some('content/docs/index.mdx'));
    });
  });
});
