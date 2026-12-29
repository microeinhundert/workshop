import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { checkoutAt, hookInputOf, inMemorySessionState, preToolUse, runHook } from '@microeinhundert/harness-kit/testing';
import { Array, Effect, FileSystem, Layer, Order, Path, pipe, String } from 'effect';

import { includedFiles } from '#src/shared/model/code-examples.ts';
import { handWrittenPages } from '#tests/helpers/docs-files.ts';
import { SESSION_TIMEOUT } from '#tests/helpers/example-session.ts';

/**
 * The folder of the guides' examples, below this package.
 */
const EXAMPLES = 'examples';

/**
 * The folder the stand-in calls work in.
 */
const REPOSITORY = '/work/repository';

/**
 * The examples that extend a package only their own repository has
 * installed: the sessions of `code-examples.guides` load them there.
 */
const EXTENDING = ['configuration/share/loosened.config.ts', 'configuration/share/repository.config.ts'];

/**
 * Where the outputs the pages show are compared with what a real run prints.
 */
const SESSION_TESTS = 'tests/shared/model';

/**
 * The files of the guides' examples with the given endings, relative to the examples folder.
 */
const exampleFiles = Effect.fn('exampleFiles')(function* (...endings: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;

  const files = yield* fileSystem.readDirectory(EXAMPLES, {
    recursive: true,
  });

  return pipe(
    files,
    Array.filter((file) => {
      return Array.some(endings, (ending) => {
        return pipe(file, String.endsWith(ending));
      });
    }),
    Array.sort(Order.String),
  );
});

layer(Layer.merge(NodeServices.layer, inMemorySessionState([checkoutAt(REPOSITORY, 'feature/docs')])), {
  buildPerTest: true,
})('The code examples of the guides', (it) => {
  it.effect(
    'load as the hook loads them: a prompt gets no notice of an invalid configuration, and a call goes through',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;
        const files = yield* exampleFiles('.config.ts', '.config.mjs');
        const configs = Array.difference(files, EXTENDING);

        const runs = yield* Effect.forEach(
          configs,
          Effect.fnUntraced(function* (file: string) {
            const config = path.resolve(EXAMPLES, file);
            const run = yield* runHook(config, preToolUse('touch notes.txt'));
            const prompt = yield* runHook(config, hookInputOf('UserPromptSubmit'));
            // A broken configuration refuses no call: the session start and each prompt carry a notice instead, and
            // every notice (invalid, unloadable, loosened, not found) names the configuration's path.
            const notice = pipe(prompt.stdout, String.includes(config)) ? prompt.stdout : '';

            return `${file}: ${run.exitCode} ${run.stderr}${notice}`;
          }),
          {
            concurrency: 1,
          },
        );

        assert.isAbove(configs.length, 4);
        assert.deepStrictEqual(
          runs,
          Array.map(configs, (file) => {
            return `${file}: 0 `;
          }),
        );
      });
    },
    SESSION_TIMEOUT,
  );

  it.effect('show no output that no test compares with a real run, and keep none that no page shows', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const pages = yield* handWrittenPages;
      const outputs = yield* exampleFiles('.txt');
      const tests = yield* fileSystem.readDirectory(SESSION_TESTS);

      const sessions = yield* Effect.forEach(
        Array.filter(tests, String.startsWith('code-examples.')),
        (test) => {
          return fileSystem.readFileString(path.join(SESSION_TESTS, test));
        },
        {
          concurrency: 1,
        },
      );

      const compared = Array.join(sessions, '\n');

      const embedded = Array.flatMap(pages, (page) => {
        return Array.map(includedFiles(page.text), (file) => {
          return path.relative(EXAMPLES, path.join(path.dirname(page.file), file));
        });
      });

      assert.isNotEmpty(outputs);
      assert.deepStrictEqual(
        Array.filter(outputs, (output) => {
          return !pipe(compared, String.includes(`'${output}'`));
        }),
        [],
      );
      assert.deepStrictEqual(Array.difference(outputs, embedded), []);
    });
  });
});
