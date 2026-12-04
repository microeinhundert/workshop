import { type Invocation, invocations, liveText, parse, type ParseResult } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, Function, Option, Predicate } from 'effect';

import { type ParsedLine, withExemptions } from '#src/features/command/lib/command-exemption.ts';
import { screenCalls } from '#src/features/command/lib/context-screening.ts';
import { screeningOf } from '#src/features/command/lib/screening-table.ts';
import { assignsVariables } from '#src/features/command/model/command-assignments.ts';
import { type CommandCall, parsedCalls, rawCalls, rawSegments } from '#src/features/command/model/command-call.ts';
import { anywhereRefusal, assignmentRefusal, lineDecision, lineWords, writeRefusal } from '#src/features/command/model/command-judgement.ts';
import { optionsTables } from '#src/features/command/model/command-presets.ts';
import type { CommandPolicyOptions, CommandTable } from '#src/features/command/model/command-table.ts';
import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { PolicyOverride } from '#src/features/hook/model/policy.ts';
import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { callWrites, type ToolUse } from '#src/features/protection/lib/tool-call-writes.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';
import { commandArgv, standardCommands } from '#src/shared/model/command-words.ts';

/**
 * What one table screens: the table, the entry's override and the hook call.
 */
interface TableScreening {
  readonly configFolder: Option.Option<string>;
  readonly input: ToolUse;
  readonly override: Option.Option<PolicyOverride>;
  readonly table: CommandTable;
}

/**
 * A Bash command line as the Policy reads it: the parse result, the commands the parser read in it, the parser's
 * failures when it could not read it completely, and then the text it runs as code (`liveText`, without the bodies of
 * heredocs that feed no interpreter) with the words of that raw text's commands.
 */
interface ReadLine {
  readonly raw: readonly (readonly string[])[];
  readonly rawText: Option.Option<string>;
  readonly read: readonly Invocation[];
  readonly result: ParseResult;
  readonly unread: Option.Option<string>;
}

/**
 * The failures of a line the parser could not read completely, joined; none for a line it read.
 */
const unreadFailures = (result: ParseResult) => {
  if (Predicate.isTagged(result, 'Parsed')) {
    return Option.none<string>();
  }

  const messages = Array.map(result.failures, ({ message }) => {
    return message;
  });

  return Option.some(Array.join(messages, '; '));
};

/**
 * The environment a line's variables read: the home folder of the session, when it is set.
 */
const lineEnvironment = Effect.map(
  sessionVariable('HOME'),
  Option.match({
    onNone: Function.constant({}),
    onSome: (home) => {
      return {
        HOME: home,
      };
    },
  }),
);

/**
 * Reads a Bash command line in the session's folder: through the parser, and through its raw text as well when the
 * parser cannot read it completely.
 */
const readLine = Effect.fnUntraced(function* (input: HookInput, command: string) {
  const environment = yield* lineEnvironment;
  const result = parse(command);
  const unread = unreadFailures(result);

  const rawText = Option.map(unread, () => {
    return liveText(result);
  });

  const line: ReadLine = {
    raw: Option.match(rawText, {
      onNone: Array.empty<readonly string[]>,
      onSome: rawSegments,
    }),
    rawText,
    read: invocations(result.script, {
      cwd: input.cwd,
      environment,
    }),
    result,
    unread,
  };

  return line;
});

/**
 * The words of every command of a line: those the parser read, and those of the raw text.
 */
const lineArgvs = (line: ReadLine) => {
  const parsed = Array.flatMap(line.read, (invocation) => {
    return Array.map(standardCommands(invocation.command), commandArgv);
  });

  return [...parsed, ...line.raw];
};

/**
 * The commands of the table the raw text of a line the parser could not read completely holds, in the text it runs as
 * code.
 */
const rawCommands = (table: CommandTable, line: ReadLine) => {
  return Option.match(line.rawText, {
    onNone: Array.empty<CommandCall>,
    onSome: (text) => {
      return rawCalls(table, text);
    },
  });
};

/**
 * The Decisions of a line's commands under a table: the parsed ones with their exemptions, then those of the raw text.
 */
const commandDecisions = Effect.fnUntraced(function* (screening: TableScreening, line: ReadLine) {
  const table = yield* screeningOf(screening.table, screening, screening.input);

  const parsedLine: ParsedLine = {
    cwd: screening.input.cwd,
    read: line.read,
    result: line.result,
    table: screening.table,
  };

  const parsed = yield* screenCalls(table, parsedCalls(screening.table, line.read), parsedLine.cwd);
  const exempted = yield* withExemptions(parsedLine, parsed);
  const fromRaw = yield* screenCalls(table, rawCommands(screening.table, line), parsedLine.cwd);

  return Array.map([...exempted, ...fromRaw], ({ decision }) => {
    return decision;
  });
});

/**
 * The refusal of a line that writes a file, for a table that denies writes: the files it writes are read as
 * self-protection reads them (`callWrites`).
 */
const writtenRefusal = (screening: TableScreening, command: string) => {
  if (screening.table.denyWrites !== true) {
    return Effect.succeed(Option.none<Decision>());
  }

  return Effect.map(callWrites(screening.input), (writes) => {
    return writeRefusal(screening.table, command, writes);
  });
};

/**
 * The refusal of a line that sets a variable, for a table that denies assignments.
 */
const assignedRefusal = (screening: TableScreening, command: string, line: ReadLine) => {
  if (screening.table.denyAssignments !== true) {
    return Option.none<Decision>();
  }

  return Option.liftPredicate(assignmentRefusal(screening.table, command), () => {
    return assignsVariables(line.result.source, line.read);
  });
};

/**
 * The refusal of a whole line before its commands are screened: a file it writes when the table denies writes, then a
 * variable it sets when the table denies assignments.
 */
const lineRefusal = Effect.fnUntraced(function* (screening: TableScreening, command: string, line: ReadLine) {
  const written = yield* writtenRefusal(screening, command);

  return Option.orElse(written, () => {
    return assignedRefusal(screening, command, line);
  });
});

/**
 * The Decision of a Bash command line under a command table: a file it writes or a variable it sets when the table
 * denies that, a token the table refuses anywhere, then each command of the tool the parser reads, and in a line it cannot read
 * completely the commands its raw text holds as well.
 */
const screenLine = Effect.fnUntraced(function* (screening: TableScreening, command: string) {
  const line = yield* readLine(screening.input, command);
  const whole = yield* lineRefusal(screening, command, line);

  const refused = Option.orElse(whole, () => {
    return anywhereRefusal(screening.table, lineWords(lineArgvs(line)));
  });

  if (Option.isSome(refused)) {
    return lineDecision([refused.value], line.unread);
  }

  const decisions = yield* commandDecisions(screening, line);

  return lineDecision(decisions, line.unread);
});

/**
 * The Decision of a Bash command line under every table, the first refusal winning.
 */
const screenTables = (tables: readonly CommandTable[], call: Omit<TableScreening, 'table'>, command: string) => {
  const each = Effect.forEach(
    tables,
    (table) => {
      const screening: TableScreening = {
        ...call,
        table,
      };

      return screenLine(screening, command);
    },
    {
      concurrency: 1,
    },
  );

  return Effect.map(each, (decisions) => {
    return lineDecision(decisions, Option.none());
  });
};

/**
 * The Decision of a hook call under every table: a Bash command line screened by each, every other call allowed.
 */
const screenCall = (tables: readonly CommandTable[], override: Option.Option<PolicyOverride>, configFolder: Option.Option<string>) => {
  return (input: HookInput) => {
    const call = Option.liftPredicate(input, HookInputSchema.isAnyOf(['PreToolUse']));

    const command = Option.flatMap(call, (screened) => {
      return screened.toolInput.command;
    });

    const screenedLine = Option.all({
      command,
      screened: call,
    });

    return Option.match(screenedLine, {
      onNone: () => {
        return Effect.succeed<Decision>(DecisionSchema.cases.Allow.make({}));
      },
      onSome: ({ command: line, screened }) => {
        return screenTables(
          tables,
          {
            configFolder,
            input: screened,
            override,
          },
          line,
        );
      },
    });
  };
};

/**
 * The command Policy's rule for its options (P4, `command-policy-constructor.ts`): it screens every Bash command line
 * before it runs under each table the options give, the first refusal winning, and allows every other call. A list
 * file that starts with `./` or `../` is read from the folder of the configuration file that names the entry. The entry's
 * override names the user's allow file, whose lines that start with a table's tool add allow items to it. The preset
 * `package-manager` without a `packageManager` gives the tables of every manager but the project's own, which it
 * detects for each call in the folder the Policy works in (`projectPackageManager`); a manager it cannot name fails the
 * call, which the Policy's fail mode answers.
 */
export const commandPolicyRule = (options: CommandPolicyOptions, { configFolder, override }: ConstructedEntry): RuleRun => {
  if (options.preset !== 'package-manager' || Predicate.isNotUndefined(options.packageManager)) {
    return screenCall(optionsTables(options), override, configFolder);
  }

  return Effect.fnUntraced(function* (input: HookInput) {
    const { root } = yield* PolicyRoot;
    const manager = yield* projectPackageManager(root);

    const detected: CommandPolicyOptions = {
      ...options,
      packageManager: manager.name,
    };

    return yield* screenCall(optionsTables(detected), override, configFolder)(input);
  });
};
