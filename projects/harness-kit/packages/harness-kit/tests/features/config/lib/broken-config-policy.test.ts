import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ConfigInvalid } from '@microeinhundert/kit-foundation';
import { Array, Duration, Effect, Fiber, type FileSystem, Function, Option, type Path, pipe, String } from 'effect';
import { TestClock } from 'effect/testing';

import { BROKEN_CONFIG_TIMEOUT, brokenConfigPolicies, type CommandJudge } from '#src/features/config/lib/broken-config-policy.ts';
import { isConfigCheckCommand, isReadOnlyCommand } from '#src/features/config/model/read-only-command.ts';
import { dispatchHook, dispatchUnreadHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';
import { hookInputOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { bashIn } from '#tests/helpers/command-guards.ts';
import { managerCheckout } from '#tests/helpers/package-manager-checkouts.ts';
import { NOT_RESTORING_COMMANDS, RESTORING_COMMANDS } from '#tests/helpers/restore-commands.ts';

/**
 * The broken configuration every case runs with: an invalid `/work/repository/harness.config.ts`.
 */
const FAILURE = ConfigInvalid.make({
  files: ['/work/repository/harness.config.ts'],
  fix: 'Correct /work/repository/harness.config.ts.',
  message: 'The harness configuration /work/repository/harness.config.ts is invalid: it does not decode.',
});

/**
 * The broken configuration's Policies, resolving paths as POSIX does for absolute and plain relative ones.
 */
const POLICIES = brokenConfigPolicies(FAILURE, (cwd, file) => {
  if (pipe(file, String.startsWith('/'))) {
    return file;
  }

  return `${cwd}/${file}`;
});

/**
 * A `PreToolUse` call of the given tool on the given file.
 */
const fileCall = (toolName: string, file: string) => {
  return HookInputSchema.cases.PreToolUse.make({
    ...preToolUse(''),
    toolInput: {
      command: Option.none(),
      filePath: Option.some(file),
      notebookPath: Option.none(),
      raw: {},
    },
    toolName,
  });
};

/**
 * A `PreToolUse` call of a tool that takes no file and no command.
 */
const toolCall = (toolName: string) => {
  return HookInputSchema.cases.PreToolUse.make({
    ...preToolUse(''),
    toolInput: {
      command: Option.none(),
      filePath: Option.none(),
      notebookPath: Option.none(),
      raw: {},
    },
    toolName,
  });
};

/**
 * How long the slow stand-in for the parser's chunk takes to load: longer than a second, as a cold disk may take.
 */
const SLOW_LOAD = Duration.millis(1500);

/**
 * The broken configuration's Policies with a judge of Bash commands that loads only after {@link SLOW_LOAD}.
 */
const SLOWLY_LOADED: readonly Policy<FileSystem.FileSystem | Path.Path>[] = brokenConfigPolicies(
  FAILURE,
  (cwd, file) => {
    return `${cwd}/${file}`;
  },
  {
    judge: Effect.delay(
      Effect.succeed<CommandJudge>({
        isConfigCheckCommand,
        isReadOnlyCommand,
      }),
      SLOW_LOAD,
    ),
  },
);

/**
 * The broken configuration's Policies with a lookup of the repair commands that dies, as a chunk that cannot load does.
 */
const LOOKUP_DIES: readonly Policy<FileSystem.FileSystem | Path.Path>[] = brokenConfigPolicies(
  FAILURE,
  (cwd, file) => {
    return `${cwd}/${file}`;
  },
  {
    repairLookup: () => {
      return Effect.die(new Error('The repair-commands chunk could not load.'));
    },
  },
);

/**
 * No Policies at all, which let every call through without a word.
 */
const NO_POLICIES: readonly Policy[] = [];

layer(NodeServices.layer)('Broken configuration Policies', (it) => {
  it.effect('denies a tool call that writes, with the problem and its fix', () => {
    return Effect.gen(function* () {
      const checkout = yield* managerCheckout('npm');
      const verdict = yield* dispatchHook(POLICIES, bashIn('rm -rf build', checkout));

      assert.deepStrictEqual(
        verdict.denial,
        Option.some(
          `${FAILURE.message}\nFix: ${FAILURE.fix} Until it loads, harness-kit lets through only reading, \`harness-kit config check\`, edits of /work/repository/harness.config.ts, and the install and the build that repair the kit, each typed alone: \`npm ci --prefix ${checkout}\`, which installs the whole project from any folder (a bare \`npm ci\` in a workspace folder may install that workspace alone and remove the kit), or \`npm run build -w @microeinhundert/harness-kit\`.`,
        ),
      );
    });
  });

  it.effect('lets read-only commands through', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchHook(POLICIES, preToolUse('git log --oneline | head -5'));

      assert.isTrue(Option.isNone(verdict.denial));
    });
  });

  it.effect('lets a read-only command through when the parser loads slowly, within its timeout', () => {
    return Effect.gen(function* () {
      const fiber = yield* dispatchHook(SLOWLY_LOADED, preToolUse('git log --oneline | head -5')).pipe(Effect.forkChild);

      yield* TestClock.adjust(SLOW_LOAD);

      const verdict = yield* Fiber.join(fiber);

      assert.deepStrictEqual([Option.isNone(verdict.denial), Duration.isLessThan(SLOW_LOAD, BROKEN_CONFIG_TIMEOUT)], [true, true]);
    });
  });

  it.effect('lets harness-kit config check through', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchHook(POLICIES, preToolUse('npx harness-kit config check --config ./harness.config.ts'));

      assert.isTrue(Option.isNone(verdict.denial));
    });
  });

  it.effect('lets the install and the build that repair a stale kit through, typed alone', () => {
    return Effect.gen(function* () {
      const checkout = yield* managerCheckout('npm');

      const verdicts = yield* Effect.forEach(
        RESTORING_COMMANDS,
        (command) => {
          return dispatchHook(POLICIES, bashIn(command, checkout));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(verdicts, (verdict) => {
          return Option.isNone(verdict.denial);
        }),
        Array.map(RESTORING_COMMANDS, Function.constTrue),
      );
    });
  });

  it.effect('denies the install and the build with shell syntax around them, another script or another target, as the hook of a bin that is not built does', () => {
    return Effect.gen(function* () {
      const checkout = yield* managerCheckout('npm');

      const writing = Array.filter(NOT_RESTORING_COMMANDS, (command) => {
        return !isReadOnlyCommand(command, checkout);
      });

      const verdicts = yield* Effect.forEach(
        writing,
        (command) => {
          return dispatchHook(POLICIES, bashIn(command, checkout));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(verdicts, (verdict) => {
          return Option.isSome(verdict.denial);
        }),
        Array.map(writing, Function.constTrue),
      );
    });
  });

  it.effect("takes the install of the project's own package manager, and no other manager's", () => {
    return Effect.gen(function* () {
      const checkout = yield* managerCheckout('pnpm');
      const own = yield* dispatchHook(POLICIES, bashIn('pnpm install --frozen-lockfile', checkout));
      const npm = yield* dispatchHook(POLICIES, bashIn('npm ci', checkout));

      assert.deepStrictEqual([Option.isNone(own.denial), Option.isSome(npm.denial)], [true, true]);
    });
  });

  it.effect('names no repair and lets no install through where the package manager cannot be told', () => {
    return Effect.gen(function* () {
      const checkout = yield* managerCheckout('npm', {
        'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
      });

      const verdict = yield* dispatchHook(POLICIES, bashIn('npm ci', checkout));

      assert.deepStrictEqual(verdict.denial, Option.some(`${FAILURE.message}\nFix: ${FAILURE.fix} Until it loads, harness-kit lets through only reading, \`harness-kit config check\` and edits of /work/repository/harness.config.ts.`));
    });
  });

  it.effect('lets reading and edits of the configuration through when the lookup of the repair commands dies, and names no repair', () => {
    return Effect.gen(function* () {
      const read = yield* dispatchHook(LOOKUP_DIES, fileCall('Read', '/work/repository/src/index.ts'));
      const edit = yield* dispatchHook(LOOKUP_DIES, fileCall('Edit', 'harness.config.ts'));
      const readingCommand = yield* dispatchHook(LOOKUP_DIES, preToolUse('git log --oneline | head -5'));
      const write = yield* dispatchHook(LOOKUP_DIES, preToolUse('rm -rf build'));

      assert.deepStrictEqual(
        [read.denial, edit.denial, readingCommand.denial, write.denial],
        [Option.none(), Option.none(), Option.none(), Option.some(`${FAILURE.message}\nFix: ${FAILURE.fix} Until it loads, harness-kit lets through only reading, \`harness-kit config check\` and edits of /work/repository/harness.config.ts.`)],
      );
    });
  });

  it.effect('lets the reading tools through', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchHook(POLICIES, fileCall('Read', '/work/repository/src/index.ts'));

      assert.isTrue(Option.isNone(verdict.denial));
    });
  });

  it.effect('lets an edit of the configuration file through, by a path relative to the call', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchHook(POLICIES, fileCall('Edit', 'harness.config.ts'));

      assert.isTrue(Option.isNone(verdict.denial));
    });
  });

  it.effect('denies an edit of any other file', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchHook(POLICIES, fileCall('Write', '/work/repository/src/index.ts'));

      assert.isTrue(Option.isSome(verdict.denial));
    });
  });

  it.effect('denies a tool that is neither a reading tool nor an edit', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchHook(POLICIES, toolCall('mcp__tracker__create_issue'));

      assert.isTrue(Option.isSome(verdict.denial));
    });
  });

  it.effect('denies a tool call whose payload it cannot read', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchUnreadHook(POLICIES, 'PreToolUse', 'tool_name is missing');

      assert.isTrue(Option.isSome(verdict.denial));
    });
  });

  it.effect('shows the problem and its fix at a session start', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchHook(POLICIES, hookInputOf('SessionStart'));

      assert.deepStrictEqual(verdict.context, Option.some(`${FAILURE.message}\nFix: ${FAILURE.fix}`));
    });
  });

  it.effect('shows the problem with a prompt without refusing it', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchHook(POLICIES, hookInputOf('UserPromptSubmit'));

      assert.deepStrictEqual([Option.isNone(verdict.denial), verdict.context], [true, Option.some(`${FAILURE.message}\nFix: ${FAILURE.fix}`)]);
    });
  });

  it.effect('never blocks a stop, even one whose payload it cannot read', () => {
    return Effect.gen(function* () {
      const read = yield* dispatchHook(POLICIES, hookInputOf('Stop'));
      const unread = yield* dispatchUnreadHook(POLICIES, 'Stop', 'stop_hook_active is missing');
      const unconfigured = yield* dispatchHook(NO_POLICIES, hookInputOf('Stop'));

      assert.deepStrictEqual([read, unread], [unconfigured, unconfigured]);
    });
  });

  it.effect('lets a finished tool call pass without a word', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchHook(POLICIES, hookInputOf('PostToolUse'));
      const unconfigured = yield* dispatchHook(NO_POLICIES, hookInputOf('PostToolUse'));

      assert.deepStrictEqual(verdict, unconfigured);
    });
  });
});
