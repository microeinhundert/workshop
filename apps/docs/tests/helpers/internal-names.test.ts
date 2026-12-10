import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Path, Record, Tuple } from 'effect';

import { internalMentionsIn } from '#tests/helpers/internal-names.ts';

/**
 * A fixture workspace in a temporary folder, with the packages of the given names, and the folder it is.
 */
const fixtureWorkspace = Effect.fn('fixtureWorkspace')(function* (names: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fileSystem.makeTempDirectoryScoped();

  yield* writeFiles(root, {
    'package.json': {
      name: 'fixture',
      private: true,
      workspaces: ['packages/*'],
    },
    ...Record.fromEntries(
      Array.map(names, (name) => {
        return Tuple.make(`packages/${path.basename(name)}/package.json`, {
          name,
        });
      }),
    ),
  });

  return root;
});

layer(NodeServices.layer)('internalMentionsIn', (it) => {
  it.effect("names, for each file, the monorepo's internal packages and paths it mentions, read from the workspaces of the repository it is given", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const workspace = yield* fixtureWorkspace(['@fixture/docs', '@fixture/internal-tool']);

      yield* fileSystem.makeDirectory(path.join(folder, 'content', 'nested'), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(folder, 'content', 'clean.mdx'), 'Install @fixture/docs and import @fixture/docs/testing.');
      yield* fileSystem.writeFileString(path.join(folder, 'content', 'nested', 'leaky.mdx'), 'Run it with `@fixture/internal-tool` from projects/some-kit/packages/some-kit.');
      yield* fileSystem.writeFileString(path.join(folder, 'content', 'logo.png'), '@fixture/internal-tool');

      const problems = yield* internalMentionsIn('@fixture/docs', [path.join(folder, 'content')], workspace);

      assert.deepStrictEqual(problems, [`${path.join(folder, 'content', 'nested', 'leaky.mdx')}: the internal package @fixture/internal-tool`, `${path.join(folder, 'content', 'nested', 'leaky.mdx')}: the monorepo path projects/`]);
    });
  });

  it.effect("leaves the published package out of the internal ones, though it is one of the repository's workspaces", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const workspace = yield* fixtureWorkspace(['@fixture/docs', '@fixture/internal-tool']);

      yield* fileSystem.writeFileString(path.join(folder, 'page.mdx'), 'See @fixture/internal-tool and @fixture/docs.');

      const problems = yield* internalMentionsIn('@fixture/docs', [folder], workspace);

      assert.deepStrictEqual(problems, [`${path.join(folder, 'page.mdx')}: the internal package @fixture/internal-tool`]);
    });
  });
});
