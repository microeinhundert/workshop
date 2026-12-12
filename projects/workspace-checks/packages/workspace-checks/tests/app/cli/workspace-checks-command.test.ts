import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { AnswerRecord, unindent } from '@microeinhundert/effect-kit';
import { printedBy } from '@microeinhundert/test-kit/features/logs/lib/console-output.ts';
import { Array, Effect, FileSystem, Function, Layer, Option, Path, pipe, Schema, Struct } from 'effect';
import { CliError, Command } from 'effect/cli';

import { workspaceChecksCommand } from '#src/app/cli/workspace-checks-command.ts';
import { BASELINE, CLEAN, VIOLATING_REPOSITORY } from '#tests/helpers/bin-repositories.ts';
import { binRepository } from '#tests/helpers/bundled-bin.ts';

/**
 * The command tree, run in process on the given arguments.
 */
const workspaceChecks = Command.runWith(workspaceChecksCommand, {
  version: '0.0.0',
});

/**
 * Runs the command tree on the given arguments against the repository at the given root.
 */
const runAt = (root: string, args: readonly string[]) => {
  return workspaceChecks([...args, '--root', root]);
};

/**
 * Runs the command tree as `runAt` does, expecting it to fail, and gives the text the command line prints for the
 * failure.
 */
const failureAt = (root: string, args: readonly string[]) => {
  return runAt(root, args).pipe(
    Effect.flip,
    Effect.map((failure) => {
      return pipe(failure, CliError.getUserMessage, Option.fromNullishOr, Option.getOrElse(Function.constant('a failure without a user message')));
    }),
  );
};

/**
 * The lines a run printed on standard output, joined.
 */
const joined = (lines: readonly unknown[]) => {
  return Array.join(Array.map(lines, globalThis.String), '\n');
};

/**
 * Runs the command tree as `runAt` does and gives what that run alone printed on standard output.
 */
const printedAt = (root: string, args: readonly string[]) => {
  return printedBy(runAt(root, args)).pipe(
    Effect.map((printed) => {
      return joined(printed.logLines);
    }),
  );
};

/**
 * Reads the report `check --json` printed, as far as the tests look into it.
 */
const decodeReport = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      ran: Schema.Array(Schema.String),
    }),
  ),
);

/**
 * Reads the explanation `explain --json` printed, as far as the tests look into it.
 */
const decodeExplanation = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      checks: Schema.Array(
        Schema.Struct({
          id: Schema.String,
          use: Schema.optionalKey(Schema.String),
          violations: Schema.Array(Schema.Unknown),
        }),
      ),
      notRun: Schema.Array(Schema.String),
    }),
  ),
);

layer(Layer.merge(NodeServices.layer, AnswerRecord.layer))('workspace-checks command tree', (it) => {
  it.effect('check passes a clean repository and prints the counts', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(CLEAN);

      const text = yield* printedAt(root, ['check']);

      assert.strictEqual(text, 'workspace-checks check passed: 2 Checks ran, 0 Violations found, every one in the baseline.');
    });
  });

  it.effect('check fails listing each new Violation and each stale baseline entry with its fix', () => {
    return Effect.gen(function* () {
      const violating = yield* binRepository(VIOLATING_REPOSITORY);

      const stale = yield* binRepository(
        Struct.assign(CLEAN, {
          'workspace-checks.baseline.json': BASELINE,
        }),
      );

      const found = yield* failureAt(violating, ['check']);
      const recorded = yield* failureAt(stale, ['check']);

      assert.include(found, 'workspace-checks check found 2 new Violations and 0 stale baseline entries.');
      assert.include(found, 'secrets: .env is tracked.\nFix: Delete .env.');
      assert.include(recorded, 'workspace-checks check found 0 new Violations and 2 stale baseline entries.');
      assert.include(recorded, 'Fix: Run `workspace-checks baseline sync` to drop it, and commit');
    });
  });

  it.effect('check fails on a baseline that records every Violation in another order than baseline sync writes, so one run covers baseline check', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(
        Struct.assign(VIOLATING_REPOSITORY, {
          'workspace-checks.baseline.json': {
            secrets: ['.env'],
            // oxlint-disable-next-line perfectionist/sort-objects -- the order a sync would not write is the point.
            mcp: ['docs'],
          },
        }),
      );

      const failure = yield* failureAt(root, ['check']);

      assert.strictEqual(
        failure,
        `workspace-checks check found the baseline ${root}/workspace-checks.baseline.json in another order than \`workspace-checks baseline sync\` writes.\nFix: Run \`workspace-checks baseline sync\` and commit ${root}/workspace-checks.baseline.json.`,
      );
    });
  });

  it.effect('check --json prints the report alone, and its failure carries only the summary', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(VIOLATING_REPOSITORY);

      const printed = yield* printedBy(failureAt(root, ['check', '--json']));
      const report = yield* decodeReport(joined(printed.logLines));

      assert.deepStrictEqual([printed.value, report.ran], ['workspace-checks check found 2 new Violations and 0 stale baseline entries.', ['secrets', 'mcp']]);
    });
  });

  it.effect('baseline check fails on a stale baseline, and baseline sync writes the one it would, after which it passes', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(VIOLATING_REPOSITORY);

      const before = yield* failureAt(root, ['baseline', 'check']);
      const sync = yield* printedAt(root, ['baseline', 'sync']);
      const after = yield* printedAt(root, ['baseline', 'check']);

      assert.include(before, 'would add 2 entries and remove 0, or write it in its sorted order.\nFix: Run `workspace-checks baseline sync` and commit');
      assert.deepStrictEqual([sync, after], [`Wrote ${root}/workspace-checks.baseline.json: 2 entries added, 0 removed.`, `${root}/workspace-checks.baseline.json holds the baseline \`workspace-checks baseline sync\` would write.`]);
    });
  });

  it.effect('config check names the entries it loaded', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(CLEAN);

      const text = yield* printedAt(root, ['config', 'check']);

      assert.strictEqual(text, `${root}/workspace-checks.config.ts loads, with 2 Checks: secrets, mcp.`);
    });
  });

  it.effect('explain prints each entry with how it is built, its Violations and its time, as text and as JSON', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(VIOLATING_REPOSITORY);

      const text = yield* printedAt(root, ['explain', '--check', 'mcp']);
      const json = yield* printedAt(root, ['explain', '--json', '--check', 'mcp']);
      const explanation = yield* decodeExplanation(json);

      assert.match(text, /^workspace-checks explain: 1 Check of .+\n\nmcp \(mcp-parity \{"claude":"agents\/claude\.json","codex":"\.codex\/config\.toml"\}\): 1 Violation in [\d.]+ ms\n {2}mcp: The MCP server `docs`/u);
      assert.deepStrictEqual(
        Array.map(explanation.checks, (check) => {
          return [check.id, check.use, check.violations.length];
        }),
        [['mcp', 'mcp-parity', 1]],
      );
    });
  });

  it.effect('explain --check names the configured entries it did not run, as text and as JSON, and none when every entry ran', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(VIOLATING_REPOSITORY);

      const text = yield* printedAt(root, ['explain', '--check', 'mcp']);
      const selected = yield* Effect.flatMap(printedAt(root, ['explain', '--json', '--check', 'mcp']), decodeExplanation);
      const all = yield* printedAt(root, ['explain']);
      const every = yield* Effect.flatMap(printedAt(root, ['explain', '--json']), decodeExplanation);

      assert.match(text, /\n\nNot run: secrets$/u);
      assert.notInclude(all, 'Not run');
      assert.deepStrictEqual([selected.notRun, every.notRun], [['secrets'], []]);
    });
  });

  it.effect('refuses an id no entry has with the ids it has', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(CLEAN);

      const failure = yield* failureAt(root, ['check', '--check', 'secret']);

      assert.strictEqual(failure, 'No entry of the configuration has the id secret.\nFix: Name the Check by the id of its entry: secrets, mcp.');
    });
  });

  it.effect('names the fix of a failure that carries none: git finding no repository, and a file a Check cannot read', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const unreadable = yield* binRepository(Struct.omit(CLEAN, ['agents/claude.json']));
      const outside = yield* binRepository(CLEAN);

      yield* fileSystem.remove(path.join(outside, '.git'), {
        recursive: true,
      });

      const file = yield* failureAt(unreadable, ['check']);
      const git = yield* failureAt(outside, ['check']);

      assert.include(file, '\nFix: Make the file the message names readable, or correct the Check that failed, then run the command again.');
      assert.include(git, 'git ls-files --stage -z exited with');
      assert.include(git, '\nFix: Run workspace-checks inside a git repository, or name the root of one with `--root <folder>`.');
    });
  });

  it.effect('names the fix of a root package.json whose workspaces reach outside the root', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(
        Struct.assign(CLEAN, {
          'package.json': {
            name: 'root',
            type: 'module',
            workspaces: ['../outside/*'],
          },
        }),
      );

      const failure = yield* failureAt(root, ['check']);

      assert.include(failure, '\nFix: Run workspace-checks inside a repository whose root package.json declares its `workspaces` as globs below the root');
    });
  });

  it.effect('reports a Check that fails without a message or with an empty fix, naming the failure and the general fix', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository({
        'workspace-checks.config.ts': unindent`
          import { Effect } from '@microeinhundert/workspace-checks/effect';

          export default {
            checks: [
              { id: 'silent', run: () => Effect.fail(new TypeError()) },
              { id: 'fixless', run: () => Effect.fail(Object.assign(new Error('The lock is held.'), { fix: '' })) },
            ],
          };
        `,
      });

      const silent = yield* failureAt(root, ['check', '--check', 'silent']);
      const fixless = yield* failureAt(root, ['check', '--check', 'fixless']);

      assert.deepStrictEqual(
        [silent, fixless],
        [
          'A Check failed with a TypeError that has no message.\nFix: Make the file the message names readable, or correct the Check that failed, then run the command again.',
          'The lock is held.\nFix: Make the file the message names readable, or correct the Check that failed, then run the command again.',
        ],
      );
    });
  });
});
