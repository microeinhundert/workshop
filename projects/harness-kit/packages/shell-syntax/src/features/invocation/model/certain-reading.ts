import { Array, Function, Match, Option, pipe, Predicate, Record, String, Struct } from 'effect';

import { argumentValue, assignedValue, declaresTilde } from '#src/features/invocation/model/argument-value.ts';
import { afterCertainCompound } from '#src/features/invocation/model/certain-compounds.ts';
import { afterCertainDefinition } from '#src/features/invocation/model/certain-functions.ts';
import { unknownShell, withoutValues } from '#src/features/invocation/model/certain-shells.ts';
import { isSourcing, wrapsInCurrentShell } from '#src/features/invocation/model/current-shell.ts';
import { expandsInText } from '#src/features/invocation/model/expanded-text.ts';
import { POSSIBLE_READING } from '#src/features/invocation/model/possible-reading.ts';
import { anyOf, forgetful } from '#src/features/invocation/model/possible-shells.ts';
import type { BuiltinCall, Reading, TextReader } from '#src/features/invocation/model/reading.ts';
import { changesDirectory, isPlainMove, lostShell, type Shell } from '#src/features/invocation/model/shell-state.ts';
import type { Unwrapped } from '#src/features/invocation/model/unwrapped.ts';
import { assignsInArithmetic, shellAfterExpansions } from '#src/features/invocation/model/variable-changes.ts';
import { programName } from '#src/features/invocation/model/word-value.ts';
import type { SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * The commands of the current shell that change it in a way the walk does not follow: a move by another name, one
 * behind zsh's words for how a command is read, a command it repeats, and arithmetic.
 */
const UNREAD = ['chdir', 'let', 'noglob', 'nocorrect', 'repeat'];

/**
 * The builtins that end the shell they run in.
 */
const ENDING = ['exit'];

/**
 * The wrappers whose options may name the folder of their command.
 */
const FOLDER_WRAPPERS = ['env', 'parallel', 'sudo'];

/**
 * An option of a wrapper that names the folder of its command, or moves it to a home folder, in a form the walk does
 * not take the folder from: `--chdir=src`, `-Csrc`, `sudo -i`.
 */
const HIDING_OPTION = /^(?:--(?:chdir|workdir|wd)=|-[CD].|-i$|--login$)/u;

/**
 * Whether a program of the current shell may do to it what the walk does not follow: one whose name it does not know
 * may be any.
 */
const isUnread = pipe(
  isSourcing,
  Predicate.or(expandsInText),
  Predicate.or((program) => {
    return Array.contains(UNREAD, program);
  }),
);

/**
 * Whether one of the wrappers of a command names its folder in a form the walk does not read.
 */
const hidesFolder = ({ wrappers }: Unwrapped) => {
  const naming = Array.filter(wrappers, ({ argv }) => {
    return Option.exists(Array.head(argv), (program) => {
      return Array.contains(FOLDER_WRAPPERS, programName(program));
    });
  });

  return Array.some(Array.flatMap(naming, Struct.get('argv')), (word) => {
    return HIDING_OPTION.test(word);
  });
};

/**
 * The name an argument `NAME=value` assigns.
 */
const assignedName = (text: string) => {
  return pipe(text, String.split('='), Array.headNonEmpty);
};

/**
 * The names a declaration (`export NAME=value`) assigns a value whose tilde the walk does not read.
 */
const unreadNames = ({ args, texts }: BuiltinCall) => {
  return Array.flatMap(args, (word, index) => {
    return pipe(
      Array.get(texts, index),
      Option.filter(() => {
        return declaresTilde(word);
      }),
      Option.map(assignedName),
      Option.toArray,
    );
  });
};

/**
 * The shells after a builtin of the current shell: none after an `exit`, and one in no folder the walk knows after a
 * move in a form it does not read.
 */
const afterCertainBuiltin = (shell: Shell, call: BuiltinCall): readonly Shell[] => {
  if (Array.contains(ENDING, call.program)) {
    return [];
  }

  if (changesDirectory(call.program) && !isPlainMove(call)) {
    return [lostShell(shell)];
  }

  const unread = unreadNames(call);

  return Array.map(POSSIBLE_READING.afterBuiltin(shell, call), (after) => {
    return withoutValues(after, unread);
  });
};

/**
 * Whether a builtin stands behind `command`, which runs it in bash, and in zsh a program of its name (`command cd`).
 */
const isBehindCommand = ({ wrappers }: BuiltinCall) => {
  return Array.some(wrappers, ({ argv }) => {
    return Option.contains(Array.head(argv), 'command');
  });
};

/**
 * Whether a command is one assignment and nothing else.
 */
const assignsAlone = ({ assignments, words }: SimpleCommand) => {
  return Array.isReadonlyArrayEmpty(words) && Predicate.isTupleOf(assignments, 1);
};

/**
 * The shell once it expanded the words of a command: every variable is unknown after arithmetic that may set one, and
 * so is one assigned beside another (`A=1 B=$A`) or for a command (`A=1 ls`), which one shell keeps and another does
 * not.
 */
const expandedShell: Reading['expandedShell'] = (shell, command, lookup) => {
  const expanded = shellAfterExpansions(shell, command, lookup);
  const known = assignsInArithmetic(command) ? forgetful(expanded) : expanded;

  if (assignsAlone(command)) {
    return known;
  }

  return withoutValues(known, Array.map(command.assignments, Struct.get('name')));
};

/**
 * A sequence some shells replace as they print it: a backslash of `echo`, and what `printf` reads its format by.
 */
const REPLACED_IN_PRINT = /[%\\]/u;

/**
 * Whether every shell prints the arguments of `echo` or `printf` as the line writes them: `printf` prints no argument
 * after a plain format, and shells differ on `echo` and a backslash.
 */
const printsPlainly: TextReader['printsPlainly'] = (program, args) => {
  return Match.value(program).pipe(
    Match.when('printf', () => {
      return Predicate.isTupleOf(args, 1) && !REPLACED_IN_PRINT.test(args[0]);
    }),
    Match.orElse(() => {
      return !Array.some(args, String.includes('\\'));
    }),
  );
};

/**
 * The reading that says of the shells a line may leave (`POSSIBLE_READING`) only what is certain: what they do not
 * agree on is unknown (`certain-findings.ts`), and so is what depends on a thing the other readings take one way.
 *
 * - An argument is known only where the program gets it as the line writes it (`argument-value.ts`).
 * - The body of a function starts in no folder it knows, and nothing is known after a call (`certain-functions.ts`).
 * - The script another shell runs knows no variable, `HOME` included: whether one is exported cannot be told from the
 *   line alone, and `sudo` gives another home folder. What the line itself writes into the script is known.
 * - Nothing is known after a script of the current shell that could be read only in part: a shell runs its first lines,
 *   or nothing of it.
 * - A script `echo` or `printf` prints is known only where every shell prints it as the line writes it.
 * - The last command of a pipe may run in the current shell, as zsh runs it, or not, as bash does.
 * - A builtin behind `command` may change the current shell, as in bash, or not, as in zsh.
 * - An `exit` is a command like any other, after which no shell is left, where `endsShell` leaves it out; a `return`
 *   ends no script, since bash goes on after one outside a function.
 * - A command of the current shell whose name the line does not tell, or that changes it in a way the walk does not
 *   follow, leaves nothing known.
 */
export const CERTAIN_READING: Reading = {
  ...POSSIBLE_READING,
  afterBuiltin: (shell, call) => {
    const after = afterCertainBuiltin(shell, call);

    if (isBehindCommand(call)) {
      return anyOf(call.walk, [shell], after);
    }

    return after;
  },
  afterCompound: afterCertainCompound,
  afterDefinition: afterCertainDefinition,
  afterPipe: (shells, last, walk) => {
    return anyOf(walk, shells, last);
  },
  afterUnread: (shell) => {
    return [unknownShell(shell)];
  },
  argumentValue,
  assignedValue,
  childShell: (shell, { folder }) => {
    return {
      ...unknownShell(shell),
      cwd: folder,
      stack: [],
    };
  },
  doubtsPartial: true,
  endsShell: Function.constFalse,
  evalShell: (shell, { given }) => {
    return withoutValues(shell, Record.keys(given()));
  },
  expandedShell,
  hidesFolder,
  isUnread,
  sharesShell: Predicate.or(wrapsInCurrentShell, (program: string) => {
    return program === 'time';
  }),
  textReader: (lookup) => {
    return {
      ...POSSIBLE_READING.textReader(lookup),
      printsPlainly,
    };
  },
};
