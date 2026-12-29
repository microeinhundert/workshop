import { Array, Function, Option, pipe, Record } from 'effect';

import { isSourcing, shellAfterUnset, wrapsInCurrentShell } from '#src/features/invocation/model/current-shell.ts';
import { shellsAfterDeclaration } from '#src/features/invocation/model/declarations.ts';
import { expandedParts, expandedWord } from '#src/features/invocation/model/expanded-text.ts';
import { afterDefinition } from '#src/features/invocation/model/function-definitions.ts';
import { afterPossibleCompound } from '#src/features/invocation/model/possible-compounds.ts';
import { afterPossibleList } from '#src/features/invocation/model/possible-lists.ts';
import { maybeForgetful } from '#src/features/invocation/model/possible-shells.ts';
import type { Reading, ScriptStart, TextReader } from '#src/features/invocation/model/reading.ts';
import { changeDirectory, lostShell, type Shell, withVariable } from '#src/features/invocation/model/shell-state.ts';
import { shellAfterExpansions, shellsAfterChange } from '#src/features/invocation/model/variable-changes.ts';
import { type VariableLookup, wordValue } from '#src/features/invocation/model/word-value.ts';

/**
 * The programs that end the shell they run in.
 */
const ENDING = ['exit', 'return'];

/**
 * The shell with what a command hands a script it runs: its
 * `NAME=value` prefixes, then the environment its wrappers set.
 */
const startingShell = (shell: Shell, { given }: ScriptStart) => {
  return Array.reduce(Record.toEntries(given()), shell, (current, [name, value]) => {
    return withVariable(current, name, value);
  });
};

/**
 * How words and the body of an unquoted heredoc read once the shell expanded them with the values the walk knows.
 */
const expandingReader = (lookup: VariableLookup): TextReader => {
  return {
    bodyText: ({ body, parts, quoted }) => {
      if (quoted) {
        return body;
      }

      return Option.map(body, () => {
        return expandedParts(parts, lookup);
      });
    },
    printsPlainly: Function.constTrue,
    wordText: (word) => {
      return expandedWord(word, lookup);
    },
  };
};

/**
 * The reading of the shells a line may leave: a part that may not run leaves the shell with and without it, a
 * declaration sets its variables, a value the line may have changed out of sight is also unknown, and the text a shell
 * hands a child (`sh -c "… $D"`, an unquoted heredoc) is expanded before the child reads it.
 *
 * A child shell sees every variable and every function that moves, exported or not: whether a name is exported cannot
 * be told from the line alone (the session's environment, `setopt allexport`, an `export` inside a function), and a
 * name read as absent would place a command where it does not run.
 */
export const POSSIBLE_READING: Reading = {
  afterBuiltin: (shell, call) => {
    return pipe(
      shellAfterUnset(shell, call),
      Option.orElse(() => {
        return changeDirectory(shell, call);
      }),
      Option.map(Array.of),
      Option.orElse(() => {
        return shellsAfterDeclaration(shell, call);
      }),
      Option.getOrElse(() => {
        return shellsAfterChange(shell, call);
      }),
    );
  },
  afterCompound: afterPossibleCompound,
  afterDefinition,
  afterList: afterPossibleList,
  afterPipe: Function.identity,
  afterUnread: (shell, walk) => {
    return maybeForgetful(walk, lostShell(shell));
  },
  argumentValue: wordValue,
  assignedValue: wordValue,
  childShell: startingShell,
  doubtsPartial: false,
  endsShell: (program) => {
    return Array.contains(ENDING, program);
  },
  evalShell: startingShell,
  expandedShell: shellAfterExpansions,
  hidesFolder: Function.constFalse,
  isUnread: isSourcing,
  sharesShell: wrapsInCurrentShell,
  textReader: expandingReader,
};
