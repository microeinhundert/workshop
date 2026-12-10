import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { internalMentionsIn } from '#tests/helpers/internal-names.ts';

layer(NodeServices.layer)('internalMentionsIn', (it) => {
  it.effect("names, for each file, the monorepo's internal packages and paths it mentions, read from the repository's workspaces", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      yield* fileSystem.makeDirectory(path.join(folder, 'content', 'nested'), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(folder, 'content', 'clean.mdx'), 'Install @microeinhundert/docs and import @microeinhundert/docs/testing.');
      yield* fileSystem.writeFileString(path.join(folder, 'content', 'nested', 'leaky.mdx'), 'Run it with `@microeinhundert/effect-kit` from projects/some-kit/packages/some-kit.');
      yield* fileSystem.writeFileString(path.join(folder, 'content', 'logo.png'), '@microeinhundert/effect-kit');

      const problems = yield* internalMentionsIn('@microeinhundert/docs', [path.join(folder, 'content')]);

      assert.deepStrictEqual(problems, [`${path.join(folder, 'content', 'nested', 'leaky.mdx')}: the internal package @microeinhundert/effect-kit`, `${path.join(folder, 'content', 'nested', 'leaky.mdx')}: the monorepo path projects/`]);
    });
  });

  it.effect("leaves the published package out of the internal ones, though it is one of the repository's workspaces", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      yield* fileSystem.writeFileString(path.join(folder, 'page.mdx'), 'See @microeinhundert/workspaces and @microeinhundert/docs.');

      const problems = yield* internalMentionsIn('@microeinhundert/docs', [folder]);

      assert.deepStrictEqual(problems, [`${path.join(folder, 'page.mdx')}: the internal package @microeinhundert/workspaces`]);
    });
  });
});
