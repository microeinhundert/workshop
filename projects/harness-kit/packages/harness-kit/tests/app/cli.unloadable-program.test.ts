import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, pipe, String } from 'effect';

import { hookPayload } from '#src/features/testing/lib/hook-payloads.ts';
import { copiedBundle, runBundleCopyIn } from '#tests/helpers/bundled-bin.ts';

/**
 * The module the bin's entry loads its program from, read from the entry's text.
 */
const PROGRAM_IMPORT = /import\(`\.\/([^`]+)`\)/u;

/**
 * A module that throws a value without a prototype while it loads, which has no conversion to a text.
 */
const UNTELLING_MODULE = "throw Object.create(null, { code: { enumerable: true, value: 'ENOLOAD' } });\n";

/**
 * A copy of the bundle, with the path of the chunk its entry loads the program from.
 */
const bundleWithProgram = Effect.fn('bundleWithProgram')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const kit = yield* temporaryDirectory();
  const bin = yield* copiedBundle(kit);
  const entry = yield* fileSystem.readFileString(bin);
  const program = yield* pipe(entry, String.match(PROGRAM_IMPORT), Effect.fromOption);

  return {
    bin,
    program: path.join(path.dirname(bin), program[1] ?? ''),
  };
});

/**
 * A prompt's hook answered by the given copy of the bundle, in a project whose configuration holds no Policy.
 */
const promptHook = Effect.fn('promptHook')(function* (bin: string) {
  const project = yield* temporaryDirectory({
    'harness.config.json': {
      policies: [],
    },
  });

  return yield* runBundleCopyIn(
    {
      bin,
      env: {},
      project,
    },
    ['hook', 'UserPromptSubmit'],
    hookPayload('UserPromptSubmit'),
  );
});

layer(NodeServices.layer)('The bin whose program cannot load', (it) => {
  it.effect('exits with 2 and names the build to run, where Node would exit with 1 on an unhandled rejection', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { bin, program } = yield* bundleWithProgram();

      // The entry without the chunk it loads its program from, as a build stopped half-way leaves it.
      yield* fileSystem.remove(program);

      const run = yield* promptHook(bin);

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, 'harness-kit could not load its command line');
      assert.include(run.stderr, 'rebuild of the kit that runs at the same moment can cause this');
      assert.include(run.stderr, 'run the command again in a moment');
      assert.include(run.stderr, 'npm run build -w @microeinhundert/harness-kit');
    });
  });

  it.effect('exits with 2 and tells what was thrown, where the program throws a value no conversion turns into a text', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { bin, program } = yield* bundleWithProgram();

      yield* fileSystem.writeFileString(program, UNTELLING_MODULE);

      const run = yield* promptHook(bin);

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, "harness-kit could not load its command line: [Object: null prototype] { code: 'ENOLOAD' }\nFix: ");
    });
  });
});
