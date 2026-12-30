import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Path } from 'effect';

import { commandLineRuns, runProgram } from '#src/features/cli/lib/program-runs.ts';
import { decodeJson } from '#src/shared/lib/json-text.ts';
import { temporaryDirectory } from '#src/shared/lib/temporary-files.ts';

/**
 * How long a case may take, which starts a process of its own.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

/**
 * A program that answers how it was started, as JSON, and says so on standard error.
 */
const PROGRAM = `
  let input = '';

  for await (const chunk of process.stdin) {
    input += chunk;
  }

  const { GIVEN, NODE_V8_COVERAGE } = process.env;

  process.stdout.write(JSON.stringify({ args: process.argv.slice(2), coverage: NODE_V8_COVERAGE ?? null, folder: process.cwd(), given: GIVEN ?? null, input, preloaded: typeof preloaded === 'undefined' ? null : preloaded }));
  process.stderr.write('started');
  process.exitCode = 3;
`;

// A live clock, since a run may be bounded by a real deadline.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Runs of a program', (it) => {
  it.effect(
    'start it on its arguments alone, without the coverage of the test, and read each output and the exit code',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const folder = yield* temporaryDirectory({
          'program.mjs': PROGRAM,
        });

        const run = yield* runProgram(path.join(folder, 'program.mjs'), ['one', '--two']);
        const answer = yield* decodeJson(run.stdout);

        assert.deepInclude(answer, {
          args: ['one', '--two'],
          coverage: null,
          given: null,
          input: '',
          preloaded: null,
        });
        assert.strictEqual(run.stderr, 'started');
        assert.strictEqual(run.exitCode, 3);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'give it a folder, variables, options of Node and a standard input',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        const folder = yield* temporaryDirectory({
          'preload.mjs': 'globalThis.preloaded = true;',
          'program.mjs': PROGRAM,
        });

        const { stdout } = yield* runProgram(path.join(folder, 'program.mjs'), [], {
          cwd: folder,
          deadline: Duration.seconds(20),
          env: {
            GIVEN: 'yes',
          },
          nodeOptions: ['--import', path.join(folder, 'preload.mjs')],
          stdin: 'typed',
        });

        const answer = yield* decodeJson(stdout);
        const realFolder = yield* fileSystem.realPath(folder);

        assert.deepInclude(answer, {
          folder: realFolder,
          given: 'yes',
          input: 'typed',
          preloaded: true,
        });
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'run it on the Node.js they are given',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        const folder = yield* temporaryDirectory({
          'other-node': '#!/bin/sh\necho "other: $*"\n',
        });

        const node = path.join(folder, 'other-node');

        yield* fileSystem.chmod(node, 0o755);

        const { stdout } = yield* runProgram('program.mjs', ['check'], {
          node,
          nodeOptions: ['--no-warnings'],
        });

        assert.strictEqual(stdout, 'other: --no-warnings program.mjs check\n');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'fail where it has not ended by its deadline',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const folder = yield* temporaryDirectory({
          'hanging.mjs': 'setInterval(() => {}, 1000);',
        });

        const failure = yield* Effect.flip(
          runProgram(path.join(folder, 'hanging.mjs'), [], {
            deadline: Duration.millis(500),
          }),
        );

        assert.isDefined(failure);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'start the command line of the package a suite of tests/app/ belongs to',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const folder = yield* temporaryDirectory({
          'src/app/cli.ts': "const words: readonly string[] = process.argv.slice(2);\nprocess.stdout.write(words.join(' '));\n",
        });

        const { exitCode, stdout } = yield* commandLineRuns(path.join(folder, 'tests', 'app'))(['check', '--all']);

        assert.strictEqual(stdout, 'check --all');
        assert.strictEqual(exitCode, 0);
      });
    },
    CASE_TIMEOUT,
  );
});
