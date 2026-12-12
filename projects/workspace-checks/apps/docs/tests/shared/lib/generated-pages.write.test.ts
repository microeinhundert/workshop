import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Path, String } from 'effect';

import { referenceGeneration } from '#src/shared/lib/generated-pages.ts';

/**
 * How long a case may run: starting Node on workspace-checks' sources takes a second, far below it.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

layer(NodeServices.layer)('writeGeneratedPages', (it) => {
  it.effect(
    'writes the reference pages into the content folder, and removes a page whose source went away',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const content = yield* fileSystem.makeTempDirectoryScoped();
        const stale = path.join(content, 'reference', 'gone.mdx');

        yield* fileSystem.makeDirectory(path.dirname(stale), {
          recursive: true,
        });
        yield* fileSystem.writeFileString(stale, 'stale');

        const written = yield* referenceGeneration.writeGeneratedPages(content);
        const first = written[0] ?? '';
        const text = yield* fileSystem.readFileString(path.join(content, first));
        const staleKept = yield* fileSystem.exists(stale);

        assert.isAbove(written.length, 0);
        assert.isTrue(String.startsWith(first, 'reference/'));
        assert.isAbove(text.length, 0);
        assert.isFalse(staleKept);
      });
    },
    CASE_TIMEOUT,
  );
});
