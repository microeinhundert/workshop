import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path, Predicate } from 'effect';

import { readHarnessKitReference, writeGeneratedPages } from '#src/shared/lib/generated-pages.ts';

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

  it.effect("fails with what builds harness-kit's reference when its bundle has none", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const dist = yield* fileSystem.makeTempDirectoryScoped();
      const failure = yield* Effect.flip(readHarnessKitReference(dist));

      assert.strictEqual(failure._tag, 'HarnessKitReferenceMissing');
      assert.isTrue(Predicate.isTagged(failure.cause, 'NotFound'));
      assert.include(failure.message, "reference.json is missing: harness-kit's build writes it, so build the kit first (npm run build --prefix projects/harness-kit/packages/harness-kit; the root prepare script builds it on npm ci).");
    });
  });
});
