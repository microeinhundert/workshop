import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Duration, Effect, FileSystem, Path, Schema, String, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import { CONFIG_LOAD_DEADLINE } from '#src/features/config/lib/config-loading.ts';
import type { FileTree } from '#src/features/testing/lib/temporary-repository.ts';
import { BASELINE, CLEAN, VIOLATING_REPOSITORY } from '#tests/helpers/bin-repositories.ts';
import { binRepository, runBin } from '#tests/helpers/bundled-bin.ts';

/**
 * How long a case that waits out the configuration's load deadline may run: the deadline and the time to start Node,
 * with room to spare.
 */
const LOAD_DEADLINE_CASE_TIMEOUT = Duration.toMillis(Duration.seconds(20));

/**
 * Runs the bin with the arguments in a repository of the given files.
 */
const runIn = Effect.fnUntraced(function* (files: FileTree, args: readonly string[]) {
  const root = yield* binRepository(files);

  return yield* runBin(root, args);
});

/**
 * The text of a file of the repository.
 */
const readIn = Effect.fnUntraced(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(root, file));
});

/**
 * Reads the report `check --json` printed, as far as the tests look into it.
 */
const decodeReport = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({
      ran: Schema.Array(Schema.String),
      staleEntries: Schema.Array(Schema.Unknown),
    }),
  ),
);

/**
 * Reads the explanation `explain --json` printed, as far as the tests look into it.
 */
const decodeExplanation = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({
      checks: Schema.Array(Schema.Unknown),
      config: Schema.String,
    }),
  ),
);

layer(NodeServices.layer)('Bundled bin', (it) => {
  it.effect('passes a repository that matches its baseline, leaving the configuration out of the text it checks', () => {
    return Effect.gen(function* () {
      const run = yield* runIn(CLEAN, ['check']);

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [0, 'workspace-checks check passed: 2 Checks ran, 0 Violations found, every one in the baseline.\n', '']);
    });
  });

  it.effect("fails on new Violations with 1, printing each with its entry's id, message and Fix: line, the entry's hint and ruleDoc in it", () => {
    return Effect.gen(function* () {
      const run = yield* runIn(VIOLATING_REPOSITORY, ['check']);

      assert.strictEqual(run.exitCode, 1);
      assert.include(run.stderr, 'workspace-checks check found 2 new Violations and 0 stale baseline entries.');
      assert.include(run.stderr, 'secrets: .env is tracked.\nFix: Delete .env.');
      assert.include(run.stderr, 'mcp: The MCP server `docs` is declared in agents/claude.json but not in .codex/config.toml, so the two agents see different servers.\nFix: Ask the platform team.\nSee docs/mcp.md.');
    });
  });

  it.effect('passes Violations the baseline records, and fails with 1 on a recorded one that no longer occurs, naming baseline sync', () => {
    return Effect.gen(function* () {
      const recorded = yield* runIn(
        Struct.assign(VIOLATING_REPOSITORY, {
          'workspace-checks.baseline.json': BASELINE,
        }),
        ['check'],
      );

      const stale = yield* runIn(
        Struct.assign(CLEAN, {
          'workspace-checks.baseline.json': BASELINE,
        }),
        ['check'],
      );

      assert.strictEqual(recorded.exitCode, 0);
      assert.strictEqual(stale.exitCode, 1);
      assert.include(stale.stderr, 'secrets: the baseline ');
      assert.include(stale.stderr, 'records .env, which the Check no longer finds.\nFix: Run `workspace-checks baseline sync` to drop it');
    });
  });

  it.effect('writes the baseline with baseline sync, printing the counts, after which baseline check passes', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(VIOLATING_REPOSITORY);
      const before = yield* runBin(root, ['baseline', 'check']);
      const sync = yield* runBin(root, ['baseline', 'sync']);
      const baseline = yield* readIn(root, 'workspace-checks.baseline.json');
      const after = yield* runBin(root, ['baseline', 'check']);

      assert.strictEqual(before.exitCode, 1);
      assert.include(before.stderr, 'is stale: `workspace-checks baseline sync` would add 2 entries and remove 0');
      assert.deepStrictEqual([sync.exitCode, sync.stdout], [0, `Wrote ${root}/workspace-checks.baseline.json: 2 entries added, 0 removed.\n`]);
      assert.strictEqual(baseline, '{\n  "mcp": [\n    "docs"\n  ],\n  "secrets": [\n    ".env"\n  ]\n}\n');
      assert.strictEqual(after.exitCode, 0);
    });
  });

  it.effect('loads the configuration with config check without running a Check', () => {
    return Effect.gen(function* () {
      const run = yield* runIn(
        {
          'workspace-checks.config.ts': unindent`
            import { Effect } from '@microeinhundert/workspace-checks/effect';

            export default { checks: [{ id: 'never', run: () => Effect.die('ran') }] };
          `,
        },
        ['config', 'check'],
      );

      assert.strictEqual(run.exitCode, 0);
      assert.include(run.stdout, 'workspace-checks.config.ts loads, with 1 Check: never.');
    });
  });

  it.effect('names a configuration problem and its fix with config check, exiting with 2', () => {
    return Effect.gen(function* () {
      const run = yield* runIn(
        {
          'workspace-checks.config.json': {
            checks: [
              {
                id: 'links',
                use: 'no-such-check',
              },
            ],
          },
        },
        ['config', 'check'],
      );

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, 'the entry links uses no-such-check, which is not a Check constructor of workspace-checks');
      assert.include(run.stderr, '\nFix: ');
    });
  });

  it.effect('prints each entry with its constructor, decoded options, Violations and timing with explain', () => {
    return Effect.gen(function* () {
      const run = yield* runIn(VIOLATING_REPOSITORY, ['explain']);

      assert.strictEqual(run.exitCode, 0);
      assert.include(run.stdout, 'workspace-checks explain: 2 Checks of ');
      assert.match(run.stdout, /\nsecrets \(written in code\): 1 Violation in [\d.]+ ms\n {2}secrets: \.env is tracked\.\n {2}Fix: Delete \.env\.\n/u);
      assert.match(run.stdout, /\nmcp \(mcp-parity \{"claude":"agents\/claude\.json","codex":"\.codex\/config\.toml"\}\): 1 Violation in [\d.]+ ms\n/u);
    });
  });

  it.effect('prints one JSON value with --json on check and explain', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(VIOLATING_REPOSITORY);
      const check = yield* runBin(root, ['check', '--json']);
      const explain = yield* runBin(root, ['explain', '--json', '--check', 'secrets']);

      assert.strictEqual(check.exitCode, 1);
      const report = yield* decodeReport(check.stdout);
      const explanation = yield* decodeExplanation(explain.stdout);

      assert.deepStrictEqual([report.ran, report.staleEntries], [['secrets', 'mcp'], []]);
      assert.deepStrictEqual([explanation.config, explanation.checks.length], [`${root}/workspace-checks.config.ts`, 1]);
    });
  });

  it.effect('runs only the entries --check names, and refuses with 2 an id no entry has, naming the ones it has', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(
        Struct.assign(VIOLATING_REPOSITORY, {
          'workspace-checks.baseline.json': {
            secrets: ['.env'],
          },
        }),
      );

      const one = yield* runBin(root, ['check', '--check', 'secrets']);
      const unknown = yield* runBin(root, ['check', '--check', 'secret']);

      assert.strictEqual(one.exitCode, 0);
      assert.include(one.stdout, '1 Check ran');
      assert.strictEqual(unknown.exitCode, 2);
      assert.include(unknown.stderr, 'No entry of the configuration has the id secret.\nFix: Name the Check by the id of its entry: secrets, mcp.\n');
    });
  });

  it.effect('loads the configuration --config names and checks the repository --root names', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(
        Struct.assign(VIOLATING_REPOSITORY, {
          'other.config.json': {
            checks: [],
          },
        }),
      );

      const fileSystem = yield* FileSystem.FileSystem;
      const outside = yield* fileSystem.makeTempDirectoryScoped();
      const run = yield* runBin(outside, ['check', '--root', root, '--config', `${root}/other.config.json`]);

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [0, 'workspace-checks check passed: 0 Checks ran, 0 Violations found, every one in the baseline.\n', '']);
    });
  });

  it.effect.each([
    {
      args: ['--help'],
      case: '--help',
      exitCode: 0,
    },
    {
      args: ['unknown'],
      case: 'a subcommand it does not have',
      exitCode: 2,
    },
    {
      args: ['check', '--unknown'],
      case: 'a flag it does not have',
      exitCode: 2,
    },
    {
      args: [],
      case: 'no subcommand',
      exitCode: 2,
    },
  ])('answers $case and exits with $exitCode, as the command lines on kit-foundation do', ({ args, exitCode }) => {
    return Effect.gen(function* () {
      const run = yield* runIn(CLEAN, args);

      assert.strictEqual(run.exitCode, exitCode);
      assert.include(String.concat(run.stdout, run.stderr), 'USAGE');
    });
  });

  it.effect.each([
    {
      case: 'a missing configuration',
      expected: 'Fix: Create ',
      files: {},
    },
    {
      case: 'a file a Check cannot read',
      expected: 'Fix: Make the file the message names readable',
      files: Struct.omit(CLEAN, ['agents/claude.json']),
    },
  ])('exits with 2, not as Violations, on $case, naming the cause and its fix', ({ expected, files }) => {
    return Effect.gen(function* () {
      const run = yield* runIn(files, ['check']);

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, expected);
    });
  });

  it.effect(
    'exits with 2 once the load deadline has passed when the configuration never finishes loading, naming the deadline and the fix',
    () => {
      return Effect.gen(function* () {
        const root = yield* binRepository({
          'workspace-checks.config.ts': 'await new Promise(() => {});\nexport default { checks: [] };\n',
        });

        // Live clock: the bin is a real child process whose deadline runs on its own clock.
        const [ran, run] = yield* Effect.timed(runBin(root, ['config', 'check'])).pipe(TestClock.withLive);

        assert.strictEqual(run.exitCode, 2);
        assert.include(run.stderr, 'workspace-checks.config.ts could not be loaded: it did not load within 5s.\nFix: Make ');
        assert.isTrue(Duration.isGreaterThanOrEqualTo(ran, CONFIG_LOAD_DEADLINE), `the bin ran ${Duration.format(ran)}, less than the deadline`);
      });
    },
    LOAD_DEADLINE_CASE_TIMEOUT,
  );

  it.effect('exits with 2 when git cannot list the files, naming the cause and its fix', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* binRepository(CLEAN);

      yield* fileSystem.remove(path.join(root, '.git'), {
        recursive: true,
      });

      const run = yield* runBin(root, ['check']);

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, 'git ls-files --stage -z exited with');
      assert.include(run.stderr, 'Fix: Run workspace-checks inside a git repository');
    });
  });
});
