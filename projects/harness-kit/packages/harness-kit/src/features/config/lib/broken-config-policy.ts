import { Array, Duration, Effect, Fiber, type FileSystem, Match, Option, type Path } from 'effect';

import type { RepairCommands } from '#src/features/config/lib/repair-commands.ts';
import type { ConfigFailure } from '#src/features/config/model/config-failures.ts';
import type { isConfigCheckCommand, isReadOnlyCommand } from '#src/features/config/model/read-only-command.ts';
import { causeProblem } from '#src/features/hook/model/cause-problem.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';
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
 * How long the broken configuration's notice may take; it decides on the call alone.
 */
const BROKEN_CONFIG_NOTICE_TIMEOUT = Duration.seconds(1);

/**
 * How long the broken configuration's Policy may take on a tool call. It fails closed, and the first Bash call it
 * screens loads the shell parser's chunk, so it gets the time of the kit's other closed Policies that load a chunk
 * (`self-protection`, `hook-bypass`): a slow disk must not deny a command that only reads. The package manager's
 * detection, which names the commands that repair the kit, runs beside that load, and only a call that does not read
 * waits for it.
 */
export const BROKEN_CONFIG_TIMEOUT = Duration.seconds(2);

/**
 * The tools that only read, which a broken configuration lets through.
 */
const READING_TOOLS = ['Glob', 'Grep', 'LS', 'Read'];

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
    readonly _tag: 'PreToolUse';
  }
>;

/**
 * What judges a Bash command for a broken configuration: whether it only reads, and whether it runs `harness-kit
 * config check`.
 */
export interface CommandJudge {
  readonly isConfigCheckCommand: typeof isConfigCheckCommand;
  readonly isReadOnlyCommand: typeof isReadOnlyCommand;
}

/**
 * The judge of Bash commands, with the shell parser it reads them by, loaded on the first Bash call a broken
 * configuration screens, so no other hook call loads the parser for it.
 */
const commandJudge: Effect.Effect<CommandJudge> = loadChunk(() => {
  return import('#src/features/config/model/read-only-command.ts');
});

/**
 * Whether a tool call only reads: a reading tool, a Bash command that only reads (by the given judge), or `harness-kit
 * config check`.
 */
const readsOnly = (judge: Effect.Effect<CommandJudge>) => {
  return (call: ToolCall) => {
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
          return Effect.map(judge, ({ isConfigCheckCommand, isReadOnlyCommand }) => {
            return isReadOnlyCommand(command, call.cwd) || isConfigCheckCommand(command, call.cwd);
          });
        },
      },
    );
  };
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
 * What looks up the commands that repair the kit in the project the given folder lies in.
 */
export type RepairLookup = (cwd: string) => Effect.Effect<Option.Option<RepairCommands>, never, FileSystem.FileSystem | Path.Path>;

/**
 * The commands that repair the kit in the project a tool call runs in, loaded with their module on the first tool call a
 * broken configuration screens past reading, so no hook call under a configuration that loads reads the package
 * manager for them.
 */
const repairCommandsAt: RepairLookup = (cwd) => {
  return Effect.flatMap(
    loadChunk(() => {
      return import('#src/features/config/lib/repair-commands.ts');
    }),
    (module) => {
      return module.repairCommandsAt(cwd);
    },
  );
};

/**
 * What the broken configuration's Policy looks things up by: the judge of Bash commands and the lookup of the commands
 * that repair the kit, each loaded with its chunk by default.
 */
export interface Lookups {
  readonly judge: Effect.Effect<CommandJudge>;
  readonly repairLookup: RepairLookup;
}

/**
 * Whether a tool call is a Bash command that repairs the kit, by the given commands.
 */
const repairs = (repair: Option.Option<RepairCommands>, call: ToolCall) => {
  return (
    call.toolName === 'Bash' &&
    Option.exists(call.toolInput.command, (command) => {
      return Option.exists(repair, (commands) => {
        return commands.repairs(command);
      });
    })
  );
};

/**
 * What a broken configuration lets through, as the refusal names it.
 */
const letThrough = (failure: ConfigFailure, repair: Option.Option<RepairCommands>) => {
  const edits = `edits of ${Array.join(failure.files, ', ')}`;

  return Option.match(repair, {
    onNone: () => {
      return `reading, \`harness-kit config check\` and ${edits}`;
    },
    onSome: ({ build, install }) => {
      return `reading, \`harness-kit config check\`, ${edits}, and the install and the build that repair the kit, each typed alone: \`${install}\` or \`${build}\``;
    },
  });
};

/**
 * The Decision on a tool call while the configuration is broken: denied unless it only reads, runs `harness-kit config
 * check`, edits a configuration file, or installs the dependencies or builds the kit, typed alone, which repairs a
 * stale build of the kit that cannot load the configuration.
 */
const toolCallDecision = (failure: ConfigFailure, resolvePath: ResolvePath, { judge, repairLookup }: Lookups) => {
  return Effect.fnUntraced(function* (call: ToolCall) {
    const lookup = yield* Effect.forkChild(repairLookup(call.cwd));
    const reads = yield* readsOnly(judge)(call);

    if (reads || editsConfig(failure, resolvePath)(call)) {
      return DecisionSchema.cases.Allow.make({});
    }

    const repair = yield* Fiber.join(lookup).pipe(
      Effect.catchDefect((defect) => {
        return Effect.logWarning('repair_commands_failed').pipe(
          Effect.annotateLogs({
            problem: causeProblem(defect),
          }),
          Effect.as(Option.none<RepairCommands>()),
        );
      }),
    );

    if (repairs(repair, call)) {
      return DecisionSchema.cases.Allow.make({});
    }

    return DecisionSchema.cases.Deny.make({
      fix: `${failure.fix} Until it loads, harness-kit lets through only ${letThrough(failure, repair)}.`,
      reason: failure.message,
    });
  });
};

/**
 * The Decision of the broken configuration's Policy for one hook call: a tool call is denied unless it only reads, runs
 * `harness-kit config check` or edits a configuration file; a session start and a prompt get the problem as context.
 */
const brokenConfigDecision = (failure: ConfigFailure, resolvePath: ResolvePath, { judge, repairLookup }: Lookups) => {
  return Match.type<HookInput>().pipe(
    Match.tags({
      PreToolUse: toolCallDecision(failure, resolvePath, {
        judge,
        repairLookup,
      }),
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
    Match.tag('PostToolUse', 'Stop', 'SubagentStop', () => {
      return Effect.succeed(DecisionSchema.cases.Allow.make({}));
    }),
    Match.exhaustive,
  );
};

/**
 * The Policies a hook runs when its configuration cannot be used, in place of the configured ones: one that fails
 * closed and denies tool calls (so a `PreToolUse` payload it cannot read is denied too), and one that fails open and
 * shows the problem at a session start and with a prompt. None runs at a stop or after a tool call, so a broken
 * configuration never blocks a stop. Bash commands are judged by the given `judge`, by default the one loaded on the first
 * Bash call, and the commands that repair the kit are looked up by the given `repairLookup`, by default the one loaded
 * with its chunk; the lookup starts beside the judge and only a call that does not read waits for it, so a lookup that is slow or
 * dies never denies a read or an edit of the configuration, and one that dies names no repair (`repair_commands_failed`).
 */
export const brokenConfigPolicies = (failure: ConfigFailure, resolvePath: ResolvePath, lookups: Partial<Lookups> = {}): readonly Policy<FileSystem.FileSystem | Path.Path>[] => {
  const run = brokenConfigDecision(failure, resolvePath, {
    judge: lookups.judge ?? commandJudge,
    repairLookup: lookups.repairLookup ?? repairCommandsAt,
  });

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
      timeout: BROKEN_CONFIG_NOTICE_TIMEOUT,
    },
  ];
};
