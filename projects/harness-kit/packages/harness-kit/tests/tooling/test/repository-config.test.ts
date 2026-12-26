import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Order, Path, pipe, String } from 'effect';

import { copyRepositoryConfig } from '#tooling/test/repository-config.ts';

/**
 * The paths of everything a project holds outside its `node_modules`, sorted.
 */
const copiedInto = Effect.fnUntraced(function* (project: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const entries = yield* fileSystem.readDirectory(project, {
    recursive: true,
  });

  return pipe(
    entries,
    Array.filter((entry) => {
      return !String.startsWith(entry, 'node_modules');
    }),
    Array.sort(Order.String),
  );
});

layer(NodeServices.layer)('Repository configuration', (it) => {
  it.effect('copies the configuration with the modules it imports, and no other file of the folder', () => {
    return Effect.gen(function* () {
      const repository = yield* temporaryDirectory({
        'harness.config.ts': '',
        'package.json': '{}',
        'tooling/harness/no-push.ts': '',
        'tooling/release/notes.ts': '',
      });

      const project = yield* temporaryDirectory();
      yield* copyRepositoryConfig(repository, repository, project);
      const copied = yield* copiedInto(project);

      assert.deepStrictEqual(copied, ['harness.config.ts', 'tooling', 'tooling/harness', 'tooling/harness/no-push.ts']);
    });
  });

  it.effect('copies a configuration that imports no module of its own alone', () => {
    return Effect.gen(function* () {
      const repository = yield* temporaryDirectory({
        'harness.config.ts': '',
      });

      const project = yield* temporaryDirectory();
      yield* copyRepositoryConfig(repository, repository, project);
      const copied = yield* copiedInto(project);

      assert.deepStrictEqual(copied, ['harness.config.ts']);
    });
  });

  it.effect("links the repository's packages, also for a configuration proposed in another folder", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const repository = yield* temporaryDirectory({
        'node_modules/effect/package.json': '{}',
      });

      const proposal = yield* temporaryDirectory({
        'harness.config.ts': '',
      });

      const project = yield* temporaryDirectory();
      yield* copyRepositoryConfig(repository, proposal, project);
      const linked = yield* fileSystem.readLink(path.join(project, 'node_modules', 'effect'));

      assert.strictEqual(linked, path.join(repository, 'node_modules', 'effect'));
    });
  });
});
