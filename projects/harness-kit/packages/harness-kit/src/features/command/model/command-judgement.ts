import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, RegExp, String } from 'effect';

import type { CommandCall } from '#src/features/command/model/command-call.ts';
import { isProductionContext } from '#src/features/command/model/command-context.ts';
import { matchingItem } from '#src/features/command/model/command-lists.ts';
import type { CommandTable, DenyToken } from '#src/features/command/model/command-table.ts';
import { type Decision, DecisionSchema, ownFixWhen } from '#src/features/hook/model/decision.ts';
import type { ShellWrites } from '#src/features/protection/model/shell-writes.ts';
import { checkedRegExp, type RegExpText, wrapped } from '#src/shared/model/regexp-text.ts';

/**
 * A command table with its lists read.
 */
export interface ScreeningTable {
  /**
   * The items of the allow list (written or from its file).
   */
  readonly allow: readonly string[];
  /**
   * The path of the user's override file, if the Policy has one.
   */
  readonly allowFile: Option.Option<string>;
  /**
   * The items of the deny list (written or from its file).
   */
  readonly deny: readonly string[];
  /**
   * The items of the local list (written or from its file).
   */
  readonly local: readonly string[];
  /**
   * The allow items the user's override file adds.
   */
  readonly overrides: readonly string[];
  /**
   * The items of the production list (written or from its file).
   */
  readonly production: readonly RegExpText[];
  readonly table: CommandTable;
}

/**
 * The characters that continue a word, a path or a name around an always-denied token: next to one of them, the token
 * is part of something else (`argocd-apps`, `argocd/apps`, `docs/argocd`).
 */
const WORD_CHARACTERS = 'A-Za-z0-9_./-';

/**
 * The step that clears a refusal when the table gives none.
 */
const BY_HAND = 'Do not run it; if it is needed, ask the developer to run it by hand.';

/**
 * A command as it is shown in a message.
 */
const shown = (call: CommandCall) => {
  return `\`${Array.join(call.argv, ' ')}\``;
};

/**
 * What the table is called in a message.
 */
const tableName = (table: CommandTable) => {
  return Option.match(Option.fromUndefinedOr(table.tool), {
    onNone: Function.constant('the command table'),
    onSome: (tool) => {
      return `the ${tool} command table`;
    },
  });
};

/**
 * A refusal of the table: the table's own `message`, if it has one, is the fix.
 */
const refusal = (table: CommandTable, reason: string, fix: string): Decision => {
  return DecisionSchema.cases.Deny.make({
    ...ownFixWhen(Predicate.isNotUndefined(table.message)),
    fix: table.message ?? fix,
    reason,
  });
};

/**
 * Whether a word holds the token where it stands alone, not as a part of a path or a longer name.
 */
const holdsToken = (token: string) => {
  const pattern = new RegExp.RegExp(`(?:^|[^${WORD_CHARACTERS}])${RegExp.escape(token)}(?:$|[^${WORD_CHARACTERS}])`, 'u');

  return (word: string) => {
    return pattern.test(word);
  };
};

/**
 * The tokens the table refuses anywhere in a line.
 */
const anywhereTokens = (table: CommandTable) => {
  return Array.filter(table.alwaysDenyTokens ?? [], (token) => {
    return token.anywhere === true;
  });
};

/**
 * The refusal of a line by a token the table refuses anywhere, if one of the words of its commands holds one.
 */
export const anywhereRefusal = (table: CommandTable, lineWords: readonly (readonly string[])[]) => {
  return Option.flatMap(
    Array.findFirst(anywhereTokens(table), (token) => {
      return Array.some(lineWords, Array.some(holdsToken(token.token)));
    }),
    (token: DenyToken) => {
      return Option.some(refusal(table, `The command line runs \`${token.token}\`, which ${tableName(table)} never allows.`, BY_HAND));
    },
  );
};

/**
 * The refusal of a command by a token the table refuses among the tool's own arguments.
 */
const tokenRefusal = (screening: ScreeningTable, call: CommandCall) => {
  const { table } = screening;

  return pipe(
    Array.findFirst(table.alwaysDenyTokens ?? [], (token) => {
      return token.anywhere !== true && Array.contains(call.args, token.token);
    }),
    Option.map((token) => {
      return refusal(table, `${shown(call)} is refused: ${tableName(table)} never allows \`${token.token}\`.`, BY_HAND);
    }),
  );
};

/**
 * The refusal of a command by an argument that matches a pattern of the table's `denyArgs` whole.
 */
const argumentRefusal = (screening: ScreeningTable, call: CommandCall) => {
  const { table } = screening;

  return pipe(
    Array.findFirst(table.denyArgs ?? [], (pattern) => {
      const whole = checkedRegExp(
        wrapped(pattern, (text) => {
          return `^(?:${text})$`;
        }),
      );

      return Array.some(call.args, (arg) => {
        return whole.test(arg);
      });
    }),
    Option.map(() => {
      return refusal(table, `${shown(call)} is refused: ${tableName(table)} denies one of its arguments.`, BY_HAND);
    }),
  );
};

/**
 * The refusal of a command on the deny list, or of the tool on its own when the table denies that (`denyBare`); when
 * the user's override file lists it too, the message says an override only adds allow entries.
 */
const denyListRefusal = (screening: ScreeningTable, call: CommandCall) => {
  if (screening.table.denyBare === true && Array.isReadonlyArrayEmpty(call.words)) {
    return Option.some(refusal(screening.table, `${shown(call)} is refused: ${tableName(screening.table)} denies its tool on its own.`, BY_HAND));
  }

  return Option.map(matchingItem(screening.deny, call.words), (item) => {
    const overridden = Option.isSome(matchingItem(screening.overrides, call.words));
    const note = overridden ? ' The override file lists it too, but an override only adds allow entries.' : '';

    return refusal(screening.table, `${shown(call)} is refused: \`${item}\` is on the deny list of ${tableName(screening.table)}.${note}`, BY_HAND);
  });
};

/**
 * The file a table that denies writes lets a line write: what goes there is discarded (`2>/dev/null`).
 */
const DISCARDED = '/dev/null';

/**
 * A redirection that may write, as the raw text of a line the parser could not read completely shows it.
 */
const RAW_WRITE = />/u;

/**
 * The step that clears the refusal of a line that writes a file.
 */
const READ_ONLY = 'Run it without writing a file; read its output where it is printed.';

/**
 * The refusal of a whole line by a table that denies writes (`denyWrites`): the first file the line would write, other
 * than `/dev/null`, or, in a line the parser could not read completely, a `>` in its raw text. None when it writes
 * nothing.
 */
export const writeRefusal = (table: CommandTable, command: string, { unparsed, writes }: ShellWrites) => {
  const written = Array.findFirst(writes, ({ path }) => {
    return path !== DISCARDED;
  });

  if (Option.isSome(written)) {
    return Option.some(refusal(table, `\`${command}\` writes ${written.value.path} through ${written.value.form}, and ${tableName(table)} allows no writes.`, READ_ONLY));
  }

  return Option.map(
    Option.filter(unparsed, (text) => {
      return RAW_WRITE.test(text);
    }),
    () => {
      return refusal(table, `\`${command}\` could not be read completely and its raw text holds a \`>\`, which may write a file, and ${tableName(table)} allows no writes.`, READ_ONLY);
    },
  );
};

/**
 * The step that clears the refusal of a line that sets a variable.
 */
const UNCHANGED_ENVIRONMENT = 'Run it without setting a variable.';

/**
 * The refusal of a whole line that sets a variable for the commands it runs, by a table that denies assignments
 * (`denyAssignments`).
 */
export const assignmentRefusal = (table: CommandTable, command: string) => {
  return refusal(table, `\`${command}\` sets a variable for the commands it runs, and ${tableName(table)} allows no assignments.`, UNCHANGED_ENVIRONMENT);
};

/**
 * What decides a command before its context is known: an always-denied token, a denied argument, the deny list, then
 * the local list, which allows a command in every context without looking the context up. None when the context and
 * the rest of the lists decide.
 */
export const screenBeforeContext = (screening: ScreeningTable, call: CommandCall) => {
  return pipe(
    tokenRefusal(screening, call),
    Option.orElse(() => {
      return argumentRefusal(screening, call);
    }),
    Option.orElse(() => {
      return denyListRefusal(screening, call);
    }),
    Option.orElse(() => {
      return Option.as(matchingItem(screening.local, call.words), DecisionSchema.cases.Allow.make({}));
    }),
  );
};

/**
 * Whether the table looks at the context at all: only a table with production patterns does.
 */
export const watchesContext = (screening: ScreeningTable) => {
  return Array.isReadonlyArrayNonEmpty(screening.production);
};

/**
 * The refusal of a command in a production context, where only local commands run.
 */
const productionRefusal = (screening: ScreeningTable, call: CommandCall, context: Option.Option<string>) => {
  const described = Option.match(context, {
    onNone: Function.constant('its context is unknown, which counts as production'),
    onSome: (name) => {
      return `context \`${name}\` is a production context`;
    },
  });

  return refusal(screening.table, `${shown(call)} is refused: ${described}, where ${tableName(screening.table)} allows only local commands.`, BY_HAND);
};

/**
 * How many of a command's words the line a refusal suggests for the override file holds: a verb and its subcommand.
 */
const SUGGESTED_WORDS = 2;

/**
 * The step that clears the refusal of a command on no list: adding its verb and subcommand to the user's override
 * file, when the Policy has one.
 */
const unlistedFix = (screening: ScreeningTable, call: CommandCall) => {
  return Option.match(screening.allowFile, {
    onNone: Function.constant(BY_HAND),
    onSome: (file) => {
      const line = Array.join([...Option.toArray(Option.fromUndefinedOr(screening.table.tool)), ...Array.take(call.words, SUGGESTED_WORDS)], ' ');

      return `If it only reads, the developer may allow it by adding the line \`${line}\` to the override file ${file}; otherwise ask the developer to run it by hand.`;
    },
  });
};

/**
 * What a command on no list gets: the table's default.
 */
const unlistedDecision = (screening: ScreeningTable, call: CommandCall): Decision => {
  const reason = `${shown(call)} is on no list of ${tableName(screening.table)}.`;

  return Match.value(screening.table.default ?? 'allow').pipe(
    Match.when('allow', () => {
      return DecisionSchema.cases.Allow.make({});
    }),
    Match.when('ask', () => {
      return DecisionSchema.cases.Ask.make({
        reason,
      });
    }),
    Match.when('deny', () => {
      return refusal(screening.table, reason, unlistedFix(screening, call));
    }),
    Match.exhaustive,
  );
};

/**
 * What decides a command once its context is known (none when the table does not look at it): a production context
 * refuses it, then the allow list and the user's override items allow it, then the table's default.
 */
export const screenAfterContext = (screening: ScreeningTable, call: CommandCall, context: Option.Option<Option.Option<string>>): Decision => {
  const isProduction = Option.exists(context, (known) => {
    return isProductionContext(screening.table, screening.production, known);
  });

  if (isProduction) {
    return productionRefusal(screening, call, Option.flatten(context));
  }

  const allowed = Option.orElse(matchingItem(screening.allow, call.words), () => {
    return matchingItem(screening.overrides, call.words);
  });

  if (Option.isSome(allowed)) {
    return DecisionSchema.cases.Allow.make({});
  }

  return unlistedDecision(screening, call);
};

/**
 * The words of every command a line runs, for the tokens a table refuses anywhere: each command's own words.
 */
export const lineWords = (argvs: readonly (readonly string[])[]) => {
  return Array.map(argvs, (argv) => {
    return Array.matchLeft(argv, {
      onEmpty: Array.empty<string>,
      onNonEmpty: (head, tail) => {
        return [programName(head), ...tail];
      },
    });
  });
};

/**
 * The note a refusal carries when the parser could not read the line completely and its raw text was matched too.
 */
const unreadNote = (failures: string) => {
  return ` The command line could not be read completely (${failures}), so its raw text was matched as well.`;
};

/**
 * The Decision of a whole line from those of its commands, in their order: the first refusal, else the questions
 * joined, else an allow. A line the parser could not read completely (`unread`, the parser's failures) says so in its
 * refusal or question.
 */
export const lineDecision = (decisions: readonly Decision[], unread: Option.Option<string>): Decision => {
  const note = Option.match(unread, {
    onNone: Function.constant(''),
    onSome: unreadNote,
  });

  const denied = Array.findFirst(decisions, DecisionSchema.guards.Deny);

  if (Option.isSome(denied)) {
    return DecisionSchema.cases.Deny.make({
      ...ownFixWhen(denied.value.ownFix === true),
      fix: denied.value.fix,
      reason: String.concat(denied.value.reason, note),
    });
  }

  const questions = Array.filter(decisions, DecisionSchema.guards.Ask);

  if (Array.isReadonlyArrayNonEmpty(questions)) {
    return DecisionSchema.cases.Ask.make({
      reason: pipe(
        questions,
        Array.map(({ reason }) => {
          return reason;
        }),
        Array.join(' '),
        String.concat(note),
      ),
    });
  }

  return DecisionSchema.cases.Allow.make({});
};
