import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';

import { PagesNotGenerated } from '#src/app/vite/generated-pages-failures.ts';
import { generatePages } from '#src/app/vite/generated-pages-setup.ts';

/**
 * A docs app in a temporary folder whose page generator (`src/app/generate-pages.ts`) has the given body.
 */
const appWithGenerator = Effect.fn('appWithGenerator')(function* (body: string) {
  return yield* temporaryDirectory({
    'src/app/generate-pages.ts': body,
  });
});

layer(NodeServices.layer)('The page generator of a docs contribution’s test run', (it) => {
  it.effect('runs the contribution’s src/app/generate-pages.ts in its folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* appWithGenerator("import { writeFileSync } from 'node:fs';\nwriteFileSync('generated.txt', 'written');\n");

      yield* generatePages(directory);

      const generated = yield* fileSystem.readFileString(path.join(directory, 'generated.txt'));

      assert.strictEqual(generated, 'written');
    });
  });

  it.effect('fails with PagesNotGenerated, naming the command and the exit code, when the generator fails', () => {
    return Effect.gen(function* () {
      const directory = yield* appWithGenerator('process.exitCode = 3;\n');
      const failure = yield* Effect.flip(generatePages(directory));

      assert.instanceOf(failure, PagesNotGenerated);
      assert.include(failure.message, 'node src/app/generate-pages.ts');
      assert.include(failure.message, 'another test run of this app');
      assert.include(failure.message, 'exit code 3');
    });
  });

  it.effect('fails with PagesNotGenerated, naming the signal, when a signal ends the generator', () => {
    return Effect.gen(function* () {
      const directory = yield* appWithGenerator("process.kill(process.pid, 'SIGKILL');\n");
      const failure = yield* Effect.flip(generatePages(directory));

      assert.instanceOf(failure, PagesNotGenerated);
      assert.include(failure.message, 'node src/app/generate-pages.ts');
      assert.include(failure.message, 'was ended by SIGKILL');
    });
  });
});
