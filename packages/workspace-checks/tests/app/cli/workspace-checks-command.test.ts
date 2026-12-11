import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, Schema, Struct } from 'effect';
import { CliError, Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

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
 * The text the run printed on standard output, one line per call.
 */
const printed = Effect.map(TestConsole.logLines, (lines) => {
  return Array.join(Array.map(lines, globalThis.String), '\n');
});

/**
 * Reads the report `check --json` printed, as far as the tests look into it.
 */
const decodeReport = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({
      ran: Schema.Array(Schema.String),
    }),
  ),
);

/**
 * Reads the explanation `explain --json` printed, as far as the tests look into it.
 */
const decodeExplanation = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({
      checks: Schema.Array(
        Schema.Struct({
          id: Schema.String,
          use: Schema.String,
          violations: Schema.Array(Schema.Unknown),
        }),
      ),
    }),
  ),
);

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('workspace-checks command tree', (it) => {
  it.effect('check passes a clean repository and prints the counts', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(CLEAN);

      yield* runAt(root, ['check']);
      const text = yield* printed;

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

  it.effect('check --json prints the report alone, and its failure carries only the summary', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(VIOLATING_REPOSITORY);

      const failure = yield* failureAt(root, ['check', '--json']);
      const text = yield* printed;
      const report = yield* decodeReport(text);

      assert.deepStrictEqual([failure, report.ran], ['workspace-checks check found 2 new Violations and 0 stale baseline entries.', ['secrets', 'mcp']]);
    });
  });

  it.effect('baseline check fails on a stale baseline, and baseline sync writes the one it would, after which it passes', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(VIOLATING_REPOSITORY);

      const before = yield* failureAt(root, ['baseline', 'check']);
      yield* runAt(root, ['baseline', 'sync']);
      yield* runAt(root, ['baseline', 'check']);
      const text = yield* printed;

      assert.include(before, 'would add 2 entries and remove 0, or write it in its sorted order.\nFix: Run `workspace-checks baseline sync` and commit');
      assert.strictEqual(text, `Wrote ${root}/workspace-checks.baseline.json: 2 entries added, 0 removed.\n${root}/workspace-checks.baseline.json holds the baseline \`workspace-checks baseline sync\` would write.`);
    });
  });

  it.effect('config check names the entries it loaded', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(CLEAN);

      yield* runAt(root, ['config', 'check']);
      const text = yield* printed;

      assert.strictEqual(text, `${root}/workspace-checks.config.ts loads, with 2 Checks: secrets, mcp.`);
    });
  });

  it.effect('explain prints each entry with how it is built, its Violations and its time, as text and as JSON', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(VIOLATING_REPOSITORY);

      yield* runAt(root, ['explain', '--check', 'mcp']);
      const text = yield* printed;
      yield* runAt(root, ['explain', '--json', '--check', 'mcp']);
      const lines = yield* TestConsole.logLines;
      const json = yield* Effect.fromOption(Array.last(lines));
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
});
