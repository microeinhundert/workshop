import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { encodeJson, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Option, Path, Struct } from 'effect';

import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { hookPayload, hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBin, runBundledBinIn } from '#tests/helpers/bundled-bin.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { FAILED_CALL_CONFIG, NO_PUSH_CONFIG, NO_PUSH_MODULES } from '#tests/helpers/config-modules.ts';

/**
 * What Claude Code writes to the hook of a Bash call that ran `npm test` and failed with the given error.
 */
const failedTestRun = (error: string) => {
  return encodeJson({
    cwd: '/work/repository',
    duration_ms: 4187,
    error,
    hook_event_name: 'PostToolUseFailure',
    is_interrupt: false,
    session_id: 'session-1',
    tool_input: {
      command: 'npm test',
    },
    tool_name: 'Bash',
    tool_use_id: 'toolu_01',
    transcript_path: '/work/transcript.jsonl',
  }).pipe(Effect.orDie);
};

/**
 * A `PostToolUse` call of `Edit` on the given file, from the given folder.
 */
const editIn = (cwd: string, file: string) => {
  return HookInputSchema.cases.PostToolUse.make({
    ...Struct.omit(preToolUse(''), ['_tag']),
    cwd,
    toolInput: {
      command: Option.none(),
      filePath: Option.some(file),
      notebookPath: Option.none(),
      raw: {},
    },
    toolName: 'Edit',
  });
};

layer(NodeServices.layer)('Bundled bin with a configuration', (it) => {
  it.effect('runs the Policies of the harness.config.ts at the project root, written in code on the kit and its Effect', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const push = yield* runBundledBinIn(root, ['hook', 'PreToolUse'], hookPayloadOf(preToolUse('git push origin main')));
      const status = yield* runBundledBinIn(root, ['hook', 'PreToolUse'], hookPayloadOf(preToolUse('git status')));

      assert.deepStrictEqual([push.exitCode, status.exitCode], [2, 0]);
      assert.include(push.stderr, 'Pushing is not allowed here.\nFix: Open a pull request instead.');
    });
  });

  it.effect('hands the agent the context a Policy gives a Bash call that failed, by the text of its error', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': FAILED_CALL_CONFIG,
      });

      const missing = yield* runBundledBinIn(root, ['hook', 'PostToolUseFailure'], failedTestRun("Exit code 1\nError: Cannot find module 'express'"));
      const other = yield* runBundledBinIn(root, ['hook', 'PostToolUseFailure'], failedTestRun('Exit code 1\n1 test failed'));

      assert.deepStrictEqual([missing.exitCode, missing.stdout], [0, '{"hookSpecificOutput":{"additionalContext":"The dependencies are not installed: run npm ci.","hookEventName":"PostToolUseFailure"}}\n']);
      assert.deepStrictEqual([other.exitCode, other.stdout], [0, '']);
    });
  });

  it.effect('runs a Policy that a TypeScript module beside the configuration holds, imported by its relative path', () => {
    return Effect.gen(function* () {
      const root = yield* configProject(NO_PUSH_MODULES);

      const push = yield* runBundledBinIn(root, ['hook', 'PreToolUse'], hookPayloadOf(preToolUse('git push origin main')));
      const status = yield* runBundledBinIn(root, ['hook', 'PreToolUse'], hookPayloadOf(preToolUse('git status')));

      assert.deepStrictEqual([push.exitCode, push.stderr], [2, 'Pushing is not allowed here.\nFix: Open a pull request instead.\n']);
      assert.deepStrictEqual([status.exitCode, status.stderr], [0, '']);
    });
  });

  it.effect.each([
    {
      args: ['hook', 'PreToolUse'],
      case: 'answering the call itself',
    },
    {
      // `--log-level` is a flag only the command line reads, so the command line answers this call.
      args: ['hook', 'PreToolUse', '--log-level', 'info'],
      case: 'through its command line',
    },
  ])("writes a refusal to standard error as the Decision's reason and nothing else, $case", ({ args }) => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const push = yield* runBundledBinIn(root, args, hookPayloadOf(preToolUse('git push origin main')));

      assert.deepStrictEqual([push.exitCode, push.stdout, push.stderr], [2, '', 'Pushing is not allowed here.\nFix: Open a pull request instead.\n']);
    });
  });

  it.effect('runs the Policies of the configuration --config names, as a plugin passes it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* configProject({
        'plugin/harness.config.ts': NO_PUSH_CONFIG,
      });

      const push = yield* runBundledBin(['hook', 'PreToolUse', '--config', path.join(root, 'plugin', 'harness.config.ts')], hookPayloadOf(preToolUse('git push')));

      assert.strictEqual(push.exitCode, 2);
    });
  });

  it.effect('lets a tool call that writes through while the configuration is broken, and names the error and the fix at the session start', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'harness.config.json': '{ "policies": [',
      });

      const run = yield* runBundledBinIn(root, ['hook', 'PreToolUse'], hookPayloadOf(preToolUse('rm -rf build')));
      const start = yield* runBundledBinIn(root, ['hook', 'SessionStart'], hookPayload('SessionStart'));

      assert.deepStrictEqual([run.exitCode, start.exitCode], [0, 0]);
      assert.include(start.stdout, 'harness.config.json could not be loaded');
      assert.include(start.stdout, 'Fix: Make');
    });
  });

  it.effect('lets a read-only command through while the configuration is broken', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const run = yield* runBundledBinIn(root, ['hook', 'PreToolUse'], hookPayloadOf(preToolUse('git diff')));

      assert.strictEqual(run.exitCode, 0);
    });
  });

  it.effect('shows a broken configuration at the session start without blocking it', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const run = yield* runBundledBinIn(root, ['hook', 'SessionStart'], hookPayload('SessionStart'));

      assert.strictEqual(run.exitCode, 0);
      assert.include(run.stdout, 'No harness configuration was found');
    });
  });

  it.effect('never blocks a stop while the configuration is broken', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const run = yield* runBundledBinIn(root, ['hook', 'Stop'], hookPayload('Stop'));

      assert.deepStrictEqual([run.exitCode, run.stdout], [0, '']);
    });
  });

  it.effect("records a Touch of an edit in a git repository under the session's state in .git", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/feature\n',
        'harness.config.json': {
          policies: [],
        },
        'src/main.ts': '',
      });

      const run = yield* runBundledBinIn(root, ['hook', 'PostToolUse'], hookPayloadOf(editIn(root, 'src/main.ts')));

      const touches = yield* fileSystem.readDirectory(path.join(root, '.git', 'harness-kit', 'session-1', 'touches'));

      assert.deepStrictEqual([run.exitCode, touches.length], [0, 1]);
    });
  });
});
