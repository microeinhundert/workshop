import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, pipe, String, Struct } from 'effect';

import { type ExampleFiles, exampleFiles, exampleRepository, exampleText, readInRepository, runExample, runProgram, withConfig, writeInRepository } from '#tests/helpers/example-repository.ts';

/**
 * A case makes a git repository and starts the command several times, about two seconds alone.
 */
const WALK_TIMEOUT = Duration.toMillis(Duration.seconds(20));

/**
 * The configuration the first guides share.
 */
const FIRST_CONFIG = 'getting-started/workspace-checks.config.ts';

/**
 * Where the guide to a central configuration installs it.
 */
const INSTALLED_CENTRAL = 'node_modules/@acme/workspace-checks-config/workspace-checks.config.json';

/**
 * What a command is to print: the text of a file of the examples, and its exit code.
 */
interface Printed {
  readonly exitCode: number;
  readonly file: string;
}

/**
 * The output a file of the examples shows, with its exit code.
 */
const printed = (file: string, exitCode: number): Printed => {
  return {
    exitCode,
    file,
  };
};

/**
 * Runs the command in the repository and holds what it prints and its exit code to what the examples show.
 */
const assertPrints = Effect.fnUntraced(function* (root: string, args: readonly string[], shown: Printed) {
  const run = yield* runExample(root, args);
  const expected = yield* exampleText(shown.file);

  assert.strictEqual(run.printed, expected);
  assert.strictEqual(run.exitCode, shown.exitCode);
});

/**
 * The repository of the baseline guide, with two Violations of the first configuration.
 */
const oldRepository = Effect.gen(function* () {
  const files = yield* exampleFiles('baseline/base');

  return yield* withConfig(files, FIRST_CONFIG);
});

/**
 * The old repository with the configuration at the given path of the examples, which extends the central one.
 */
const extendingRepository = Effect.fnUntraced(function* (config: string) {
  const old = yield* oldRepository;
  const central = yield* exampleText('central-configuration/central.config.json');

  const installed: ExampleFiles = {
    [INSTALLED_CENTRAL]: central,
  };

  const files = yield* withConfig(Struct.assign(old, installed), config);

  return yield* exampleRepository(files);
});

layer(NodeServices.layer)('The examples of the guides', (it) => {
  it.effect(
    'getting started ends in a passing run, by way of a missing file',
    () => {
      return Effect.gen(function* () {
        const readme = yield* exampleText('getting-started/README.md.txt');

        const files = yield* withConfig(
          {
            'package.json': '{ "name": "acme", "type": "module", "workspaces": ["packages/widgets"] }\n',
            'packages/widgets/package.json': '{ "name": "@acme/widgets" }\n',
          },
          FIRST_CONFIG,
        );

        const guide = '# Guide\n';
        const root = yield* exampleRepository(files);

        const staged = yield* exampleRepository(
          Struct.assign(files, {
            'docs/guide.md': guide,
            'README.md': readme,
          }),
        );

        yield* writeInRepository(root, 'README.md', readme);
        yield* assertPrints(root, ['check'], printed('getting-started/missing.txt', 1));
        yield* writeInRepository(root, 'docs/guide.md', guide);
        yield* assertPrints(root, ['check'], printed('getting-started/untracked.txt', 1));
        yield* assertPrints(staged, ['check'], printed('getting-started/passed.txt', 0));
      });
    },
    WALK_TIMEOUT,
  );

  it.effect(
    'the baseline records what is there, and drops what is fixed',
    () => {
      return Effect.gen(function* () {
        const files = yield* oldRepository;
        const fixed = yield* exampleText('baseline/fixed/README.md.txt');
        const baseline = yield* exampleText('baseline/baseline.txt');
        const root = yield* exampleRepository(files);

        yield* assertPrints(root, ['baseline', 'sync'], printed('baseline/synced.txt', 0));

        const written = yield* readInRepository(root, 'workspace-checks.baseline.json');

        assert.strictEqual(written, baseline);

        yield* assertPrints(root, ['check'], printed('baseline/passed.txt', 0));
        yield* writeInRepository(root, 'README.md', fixed);
        yield* assertPrints(root, ['check'], printed('baseline/stale.txt', 1));
        yield* assertPrints(root, ['baseline', 'sync'], printed('baseline/dropped.txt', 0));
      });
    },
    WALK_TIMEOUT,
  );

  it.effect(
    'the report of `check --json` on a workspace in the wrong place',
    () => {
      return Effect.gen(function* () {
        const files = yield* exampleFiles('ci/base');
        const configured = yield* withConfig(files, FIRST_CONFIG);
        const root = yield* exampleRepository(configured);
        const run = yield* runExample(root, ['check', '--check', 'location', '--json']);
        const report = yield* exampleText('ci/report.txt');

        assert.strictEqual(run.stdout, report);
        assert.strictEqual(run.exitCode, 1);
      });
    },
    WALK_TIMEOUT,
  );

  it.effect(
    'the hint and the rule document of an entry, in a TypeScript and in a JSON configuration',
    () => {
      return Effect.gen(function* () {
        const files = yield* exampleFiles('baseline/base');
        const typed = yield* withConfig(files, 'configuration/workspace-checks.config.ts');
        const json = yield* exampleText('configuration/workspace-checks.config.json');
        const expected = yield* exampleText('configuration/hinted.txt');

        const roots = yield* Effect.forEach(
          [
            typed,
            Struct.assign(files, {
              'workspace-checks.config.json': json,
            }),
          ],
          exampleRepository,
          {
            concurrency: 1,
          },
        );

        const runs = yield* Effect.forEach(
          roots,
          (root) => {
            return runExample(root, ['check']);
          },
          {
            concurrency: 1,
          },
        );

        const violations = Array.map(runs, (run) => {
          return pipe(run.printed, String.split('\n\n'), Array.drop(1), Array.join('\n\n'));
        });

        assert.deepStrictEqual(violations, [expected, expected]);
        assert.deepStrictEqual(Array.map(runs, Struct.get('exitCode')), [1, 1]);
      });
    },
    WALK_TIMEOUT,
  );

  it.effect(
    'a configuration that tightens the central one loads, and one that loosens it does not',
    () => {
      return Effect.gen(function* () {
        const tightened = yield* extendingRepository('central-configuration/workspace-checks.config.ts');
        const loosened = yield* extendingRepository('central-configuration/loosened.config.ts');

        yield* assertPrints(tightened, ['config', 'check'], printed('central-configuration/loads.txt', 0));
        yield* assertPrints(loosened, ['config', 'check'], printed('central-configuration/loosened.txt', 2));
      });
    },
    WALK_TIMEOUT,
  );

  it.effect(
    'a Check written in code runs from the configuration',
    () => {
      return Effect.gen(function* () {
        const old = yield* oldRepository;
        const constructor = yield* exampleText('extending/todo-free.ts');
        const expected = yield* exampleText('extending/violation.txt');

        const files = yield* withConfig(
          Struct.assign(old, {
            'src/index.ts': '// TODO: handle errors\n',
            'todo-free.ts': constructor,
          }),
          'extending/workspace-checks.config.ts',
        );

        const root = yield* exampleRepository(files);
        const run = yield* runExample(root, ['check', '--check', 'todo-free']);

        assert.include(run.printed, `\n\n${expected}`);
        assert.strictEqual(run.exitCode, 1);
      });
    },
    WALK_TIMEOUT,
  );

  it.effect(
    '`explain` and a program that uses the library',
    () => {
      return Effect.gen(function* () {
        const old = yield* oldRepository;
        const program = yield* exampleText('library/count-violations.ts');
        const counted = yield* exampleText('library/counted.txt');

        const root = yield* exampleRepository(
          Struct.assign(old, {
            'count-violations.ts': program,
          }),
        );

        yield* assertPrints(root, ['explain', '--check', 'broken-link'], printed('command-line/explained.txt', 0));
        yield* assertPrints(root, ['explain', '--check', 'broken-link', '--json'], printed('command-line/explained-json.txt', 0));

        const run = yield* runProgram(root, 'count-violations.ts');

        assert.strictEqual(run.printed, counted);
        assert.strictEqual(run.exitCode, 0);
      });
    },
    WALK_TIMEOUT,
  );
});
