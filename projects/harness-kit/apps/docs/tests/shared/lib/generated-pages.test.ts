import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { writeGeneratedPages } from '#src/shared/lib/generated-pages.ts';

layer(NodeServices.layer)('writeGeneratedPages', (it) => {
  it.effect('writes the reference pages into the content folder, and removes a page whose source went away', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const parent = yield* fileSystem.makeTempDirectoryScoped();
      const content = path.join(parent, 'docs');
      const stale = path.join(content, 'reference', 'gone.mdx');

      yield* fileSystem.makeDirectory(path.dirname(stale), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(stale, 'stale');

      const written = yield* writeGeneratedPages(content);
      const cli = yield* fileSystem.readFileString(path.join(content, 'reference', 'cli.mdx'));

      assert.includeMembers(written, ['reference/cli.mdx', 'reference/meta.json']);
      assert.include(cli, '## `harness-kit settings sync`');
      const staleKept = yield* fileSystem.exists(stale);

      assert.isFalse(staleKept);
    });
  });
});
