import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Option, Path } from 'effect';

import { buildProblem, missingBuildMessage } from '#tests/helpers/workspace-checks-build.ts';

/**
 * The manifest of a stand-in package whose entry is `dist/workspace-checks.mjs`.
 */
const MANIFEST = '{"exports":{".":{"default":"./dist/workspace-checks.mjs"}}}';

/**
 * A package folder holding the manifest and, when asked, the built entry.
 */
const packageFolder = Effect.fn('packageFolder')(function* (built: boolean) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* fileSystem.makeTempDirectoryScoped();

  yield* fileSystem.writeFileString(path.join(directory, 'package.json'), MANIFEST);

  if (built) {
    yield* fileSystem.makeDirectory(path.join(directory, 'dist'));
    yield* fileSystem.writeFileString(path.join(directory, 'dist', 'workspace-checks.mjs'), '');
  }

  return directory;
});

layer(NodeServices.layer)('The workspace-checks build check', (it) => {
  it.effect('names the missing entry and the turbo command that builds it', () => {
    return Effect.gen(function* () {
      const directory = yield* packageFolder(false);
      const found = yield* buildProblem(directory);
      const problem = Option.getOrThrow(found);

      assert.include(problem, 'dist/workspace-checks.mjs');
      assert.include(problem, 'npx turbo run test --filter=@microeinhundert/repository-checks');
    });
  });

  it.effect('finds nothing wrong where the entry exists', () => {
    return Effect.gen(function* () {
      const directory = yield* packageFolder(true);
      const found = yield* buildProblem(directory);

      assert.isTrue(Option.isNone(found));
    });
  });

  it('puts the entry into the message', () => {
    assert.include(missingBuildMessage('/x/dist/a.mjs'), '/x/dist/a.mjs');
  });
});
