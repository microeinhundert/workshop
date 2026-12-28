import { Array, Function, Option, pipe, Predicate, Record, String, Struct } from 'effect';

import { argumentValue, assignedValue, declaresUnlike } from '#src/features/invocation/model/argument-value.ts';
import { afterCertainCompound } from '#src/features/invocation/model/certain-compounds.ts';
import { afterCertainDefinition } from '#src/features/invocation/model/certain-functions.ts';
import { afterArithmetic, SEPARATORS, startedShell, unknownShell, withoutAnyValue, withoutValues } from '#src/features/invocation/model/certain-shells.ts';
import { certainReader } from '#src/features/invocation/model/certain-text.ts';
import { isSourcing, wrapsInCurrentShell } from '#src/features/invocation/model/current-shell.ts';
import { declaredName, isDeclaring } from '#src/features/invocation/model/declarations.ts';
import { expandsInText } from '#src/features/invocation/model/expanded-text.ts';
import { POSSIBLE_READING } from '#src/features/invocation/model/possible-reading.ts';
import { anyOf } from '#src/features/invocation/model/possible-shells.ts';
import type { BuiltinCall, Reading } from '#src/features/invocation/model/reading.ts';
import { changesDirectory, isHomelessMove, isPlainMove, lostShell, type Shell } from '#src/features/invocation/model/shell-state.ts';
import type { Unwrapped } from '#src/features/invocation/model/unwrapped.ts';
import { commandParameters, hidesName, shellAfterExpansions } from '#src/features/invocation/model/variable-changes.ts';
import { programName, type VariableLookup, wordValue } from '#src/features/invocation/model/word-value.ts';
import type { Parameter, SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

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
 * The names a declaration (`export NAME=value`) assigns a value the shells do not read alike; none for any other
 * command.
 */
const unreadNames = ({ args, lookup, program, texts }: BuiltinCall) => {
  if (!isDeclaring(program)) {
    return [];
  }

  return Array.flatMap(args, (word, index) => {
    return pipe(
      Array.get(texts, index),
      Option.filter(() => {
        return declaresUnlike(word, lookup);
      }),
      Option.map(declaredName),
      Option.toArray,
    );
  });
};

/**
 * The shells after a command that ends no shell and moves none out of sight: every variable is unknown after a builtin
 * that may change one whose name the walk cannot read.
 */
const afterChanges = (shell: Shell, call: BuiltinCall) => {
  const after = POSSIBLE_READING.afterBuiltin(shell, call);

  if (hidesName(call)) {
    return anyOf(call.walk, Array.map(after, withoutAnyValue));
  }

  const unread = unreadNames(call);

  return Array.map(after, (left) => {
    return withoutValues(left, unread);
  });
};

/**
 * The shells after a builtin of the current shell: none after an `exit`, and one in no folder the walk knows after a
 * move in a form it does not read. A `cd` to an empty home folder leaves the shell where it is, with or without a
 * folder it comes from.
 */
const afterCertainBuiltin = (shell: Shell, call: BuiltinCall): readonly Shell[] => {
  if (Array.contains(ENDING, call.program)) {
    return [];
  }

  if (changesDirectory(call.program) && !isPlainMove(call)) {
    return [lostShell(shell)];
  }

  const after = afterChanges(shell, call);

  if (isHomelessMove(call)) {
    return anyOf(call.walk, [shell], after);
  }

  return after;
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
 * An expansion that assigns its variable whatever it held, in zsh alone: `${name::=value}`.
 */
const REPLACING_EXPANSION = /^\$\{\w+::=/u;

/**
 * Whether an expansion may assign a variable whose name the walk does not read: one with a sign or flags before the
 * name (`${=name:=value}`, `${(P)name::=value}`, `${!name:=value}`). It looks for an `=` and no further, so it may
 * answer yes for one that assigns nothing (`${@:-a=b}`), never the reverse.
 */
const assignsHidden = ({ text }: Parameter) => {
  return /^\$\{\W/u.test(text) && pipe(text, String.includes('='));
};

/**
 * The shell after the expansions of a command that zsh takes for assignments.
 */
const afterZshExpansions = (shell: Shell, command: SimpleCommand) => {
  const parameters = commandParameters(command);

  if (Array.some(parameters, assignsHidden)) {
    return withoutAnyValue(shell);
  }

  const replaced = Array.filter(parameters, ({ text }) => {
    return REPLACING_EXPANSION.test(text);
  });

  return withoutValues(shell, Array.map(replaced, Struct.get('name')));
};

/**
 * Whether a command surely gives its shell the separators back that it was run with (`IFS=: read …`): a shell keeps
 * them past a command of no words, or of none but empty variables, and past one that names them (`IFS=: export IFS`).
 */
const restoresSeparators = ({ words }: SimpleCommand, lookup: VariableLookup) => {
  const runs = Option.exists(Array.head(words), (word) => {
    return Option.exists(wordValue(word, lookup), String.isNonEmpty);
  });

  return (
    runs &&
    !Array.some(words, (word) => {
      return pipe(wordText(word), String.includes(SEPARATORS));
    })
  );
};

/**
 * The names a command assigns before its words that are unknown after it.
 */
const withheldNames = (command: SimpleCommand, lookup: VariableLookup) => {
  const names = Array.map(command.assignments, Struct.get('name'));

  if (!Array.contains(names, SEPARATORS) || !restoresSeparators(command, lookup)) {
    return names;
  }

  return Array.filter(names, (name) => {
    return name !== SEPARATORS;
  });
};

/**
 * The shell once it expanded the words of a command: a variable is unknown after arithmetic that may set it, and so is
 * one assigned beside another (`A=1 B=$A`) or for a command (`A=1 ls`), which one shell keeps and another does not.
 */
const expandedShell: Reading['expandedShell'] = (shell, command, lookup) => {
  const expanded = afterZshExpansions(shellAfterExpansions(shell, command, lookup), command);
  const known = afterArithmetic(expanded, command);

  if (assignsAlone(command)) {
    return known;
  }

  return withoutValues(known, withheldNames(command, lookup));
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
    return startedShell(shell, folder);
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
  textReader: certainReader,
};
