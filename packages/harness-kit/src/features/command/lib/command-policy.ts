import { type Invocation, invocations, type Location, parse, type ParseResult } from '@studio/shell-syntax';
import { Array, Duration, Effect, Function, Option, Predicate } from 'effect';

import { type ParsedLine, withExemptions } from '#src/features/command/lib/command-exemption.ts';
import { screenCalls } from '#src/features/command/lib/context-screening.ts';
import { screeningOf } from '#src/features/command/lib/screening-table.ts';
import { type CommandCall, parsedCalls, rawCalls, rawSegments } from '#src/features/command/model/command-call.ts';
import { anywhereRefusal, assignmentRefusal, lineDecision, lineWords, writeRefusal } from '#src/features/command/model/command-judgement.ts';
import type { CommandTable } from '#src/features/command/model/command-table.ts';
import type { PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { PolicyOverride } from '#src/features/hook/model/policy.ts';
import { shellWrites } from '#src/features/protection/model/shell-writes.ts';
import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';
import { commandArgv, standardCommands } from '#src/shared/model/command-words.ts';

/**
 * How long the command Policy may take by default: long enough for a context command and the list files.
 */
export const COMMAND_POLICY_TIMEOUT = Duration.seconds(10);

/**
 * What one table screens: the table, the entry's override and the hook call.
 */
interface TableScreening {
  readonly input: HookInput;
  readonly override: Option.Option<PolicyOverride>;
  readonly table: CommandTable;
}

/**
 * A Bash command line as the Policy reads it: the environment its variables read, the parse result, the commands the
 * parser read in it, the parser's failures when it could not read it completely, and the words of the raw text's
 * commands then.
 */
interface ReadLine {
  readonly environment: Location['environment'];
  readonly raw: readonly (readonly string[])[];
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

  const line: ReadLine = {
    environment,
    raw: Option.match(unread, {
      onNone: Array.empty<readonly string[]>,
      onSome: () => {
        return rawSegments(result.source);
      },
    }),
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
 * The commands of the table the raw text of a line the parser could not read completely holds.
 */
const rawCommands = (table: CommandTable, line: ReadLine) => {
  return Option.match(line.unread, {
    onNone: Array.empty<CommandCall>,
    onSome: () => {
      return rawCalls(table, line.result.source);
    },
  });
};

/**
 * The Decisions of a line's commands under a table: the parsed ones with their exemptions, then those of the raw text.
 */
const commandDecisions = Effect.fnUntraced(function* (screening: TableScreening, line: ReadLine) {
  const table = yield* screeningOf(screening.table, screening.override, screening.input);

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
 * The reading of a line's assignments, loaded on the first line a table that denies assignments screens.
 */
const commandAssignments = loadChunk(() => {
  return import('#src/features/command/model/command-assignments.ts');
});

/**
 * The refusal of a line that writes a file, for a table that denies writes: the files it writes are read from the
 * session's folder, as self-protection reads them.
 */
const writtenRefusal = (screening: TableScreening, command: string, line: ReadLine) => {
  if (screening.table.denyWrites !== true) {
    return Option.none<Decision>();
  }

  return writeRefusal(
    screening.table,
    command,
    shellWrites(command, {
      cwd: screening.input.cwd,
      environment: line.environment,
    }),
  );
};

/**
 * The refusal of a line that sets a variable, for a table that denies assignments; nothing loads for any other table.
 */
const assignedRefusal = (screening: TableScreening, command: string, line: ReadLine) => {
  if (screening.table.denyAssignments !== true) {
    return Effect.succeed(Option.none<Decision>());
  }

  return Effect.map(commandAssignments, ({ assignsVariables }) => {
    return Option.liftPredicate(assignmentRefusal(screening.table, command), () => {
      return assignsVariables(line.result.source, line.read);
    });
  });
};

/**
 * The refusal of a whole line before its commands are screened: a file it writes when the table denies writes, then a
 * variable it sets when the table denies assignments.
 */
const lineRefusal = (screening: TableScreening, command: string, line: ReadLine) => {
  const written = writtenRefusal(screening, command, line);

  if (Option.isSome(written)) {
    return Effect.succeed(written);
  }

  return assignedRefusal(screening, command, line);
};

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
const screenCall = (tables: readonly CommandTable[], override: Option.Option<PolicyOverride>) => {
  return (input: HookInput) => {
    const command = Option.flatMap(Option.liftPredicate(input, HookInputSchema.isAnyOf(['PreToolUse'])), (call) => {
      return call.toolInput.command;
    });

    return Option.match(command, {
      onNone: () => {
        return Effect.succeed<Decision>(DecisionSchema.cases.Allow.make({}));
      },
      onSome: (line) => {
        return screenTables(
          tables,
          {
            input,
            override,
          },
          line,
        );
      },
    });
  };
};

/**
 * The command Policy's rule for its tables (P4): it screens every Bash command line before it runs under each table,
 * the first refusal winning, and allows every other call; with `agentTypes`, only for those agents. The entry's override
 * names the user's allow file, whose lines that start with a table's tool add allow items to it.
 */
export const commandRule = (tables: readonly CommandTable[], agentTypes: Option.Option<readonly string[]>, override: Option.Option<PolicyOverride>): PolicyRule => {
  const rule: PolicyRule = {
    events: ['PreToolUse'],
    run: screenCall(tables, override),
    tools: ['Bash'],
  };

  return Option.match(agentTypes, {
    onNone: Function.constant(rule),
    onSome: (types) => {
      return {
        ...rule,
        agentTypes: types,
      };
    },
  });
};
