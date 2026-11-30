import { Array, Duration, Effect, Match, Option } from 'effect';

import type { ConfigFailure } from '#src/features/config/model/config-failures.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';

/**
 * The id messages name the broken configuration's Policy by.
 */
export const BROKEN_CONFIG_POLICY_ID = PolicyIdSchema.make('harness-config');

/**
 * The id of the Policy that shows a broken configuration's problem.
 */
const BROKEN_CONFIG_NOTICE_ID = PolicyIdSchema.make('harness-config-notice');

/**
 * How long the broken configuration's Policies may take; they decide on the call alone.
 */
const BROKEN_CONFIG_TIMEOUT = Duration.seconds(1);

/**
 * The tools that only read, which a broken configuration lets through.
 */
const READING_TOOLS = ['Glob', 'Grep', 'LS', 'Read'];

/**
 * The tools that edit one file, named by `file_path` or `notebook_path`.
 */
const EDITING_TOOLS = ['Edit', 'MultiEdit', 'NotebookEdit', 'Write'];

/**
 * Resolves a path a tool call names against the call's working directory, to an absolute path.
 */
export type ResolvePath = (cwd: string, file: string) => string;

/**
 * A `PreToolUse` call.
 */
type ToolCall = Extract<
  HookInput,
  {
    readonly event: 'PreToolUse';
  }
>;

/**
 * The judge of Bash commands, with the shell parser it reads them by, loaded on the first Bash call a broken
 * configuration screens, so no other hook call loads the parser for it.
 */
const commandJudge = loadChunk(() => {
  return import('#src/features/config/model/read-only-command.ts');
});

/**
 * Whether a tool call only reads: a reading tool, a Bash command that only reads, or `harness-kit config check`.
 */
const readsOnly = (call: ToolCall) => {
  if (Array.contains(READING_TOOLS, call.toolName)) {
    return Effect.succeed(true);
  }

  return Option.match(
    Option.filter(call.toolInput.command, () => {
      return call.toolName === 'Bash';
    }),
    {
      onNone: () => {
        return Effect.succeed(false);
      },
      onSome: (command) => {
        return Effect.map(commandJudge, ({ isConfigCheckCommand, isReadOnlyCommand }) => {
          return isReadOnlyCommand(command, call.cwd) || isConfigCheckCommand(command, call.cwd);
        });
      },
    },
  );
};

/**
 * Whether a tool call edits one of the configuration's files.
 */
const editsConfig = (failure: ConfigFailure, resolvePath: ResolvePath) => {
  return (call: ToolCall) => {
    const target = Option.orElse(call.toolInput.filePath, () => {
      return call.toolInput.notebookPath;
    });

    return (
      Array.contains(EDITING_TOOLS, call.toolName) &&
      Option.exists(target, (file) => {
        return Array.contains(failure.files, resolvePath(call.cwd, file));
      })
    );
  };
};

/**
 * What the agent reads about the broken configuration.
 */
const notice = (failure: ConfigFailure) => {
  return `${failure.message}\nFix: ${failure.fix}`;
};

/**
 * The Decision on a tool call while the configuration is broken: denied unless it only reads, runs `harness-kit config
 * check` or edits a configuration file.
 */
const toolCallDecision = (failure: ConfigFailure, resolvePath: ResolvePath) => {
  return (call: ToolCall) => {
    return Effect.map(readsOnly(call), (reads): Decision => {
      if (reads || editsConfig(failure, resolvePath)(call)) {
        return DecisionSchema.cases.Allow.make({});
      }

      return DecisionSchema.cases.Deny.make({
        fix: `${failure.fix} Until it loads, harness-kit lets through only reading, \`harness-kit config check\` and edits of ${Array.join(failure.files, ', ')}.`,
        reason: failure.message,
      });
    });
  };
};

/**
 * The Decision of the broken configuration's Policy for one hook call: a tool call is denied unless it only reads, runs
 * `harness-kit config check` or edits a configuration file; a session start and a prompt get the problem as context.
 */
const brokenConfigDecision = (failure: ConfigFailure, resolvePath: ResolvePath) => {
  return Match.type<HookInput>().pipe(
    Match.discriminators('event')({
      PreToolUse: toolCallDecision(failure, resolvePath),
      SessionStart: () => {
        return Effect.succeed(
          DecisionSchema.cases.Context.make({
            text: notice(failure),
          }),
        );
      },
      UserPromptSubmit: () => {
        return Effect.succeed(
          DecisionSchema.cases.Context.make({
            text: notice(failure),
          }),
        );
      },
    }),
    Match.orElse(() => {
      return Effect.succeed(DecisionSchema.cases.Allow.make({}));
    }),
  );
};

/**
 * The Policies a hook runs when its configuration cannot be used, in place of the configured ones: one that fails
 * closed and denies tool calls (so a `PreToolUse` payload it cannot read is denied too), and one that fails open and
 * shows the problem at a session start and with a prompt. None runs at a stop or after a tool call, so a broken
 * configuration never blocks a stop.
 */
export const brokenConfigPolicies = (failure: ConfigFailure, resolvePath: ResolvePath): readonly Policy[] => {
  const run = brokenConfigDecision(failure, resolvePath);

  return [
    {
      events: ['PreToolUse'],
      failMode: 'closed',
      id: BROKEN_CONFIG_POLICY_ID,
      run,
      timeout: BROKEN_CONFIG_TIMEOUT,
    },
    {
      events: ['SessionStart', 'UserPromptSubmit'],
      failMode: 'open',
      id: BROKEN_CONFIG_NOTICE_ID,
      run,
      timeout: BROKEN_CONFIG_TIMEOUT,
    },
  ];
};
