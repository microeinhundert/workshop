import { Array, Option, pipe, Predicate, Record } from 'effect';

import { shellAfterUnset } from '#src/features/invocation/model/current-shell.ts';
import { shellsAfterDeclaration } from '#src/features/invocation/model/declarations.ts';
import { expandedParts, expandedWord, expandsInText } from '#src/features/invocation/model/expanded-text.ts';
import { afterPossibleCompound } from '#src/features/invocation/model/possible-compounds.ts';
import { afterPossibleList } from '#src/features/invocation/model/possible-lists.ts';
import { maybeForgetful } from '#src/features/invocation/model/possible-shells.ts';
import type { GivenEnvironment, Reading, TextReader } from '#src/features/invocation/model/reading.ts';
import { changeDirectory, lostShell, type Shell, withVariable } from '#src/features/invocation/model/shell-state.ts';
import { shellAfterExpansions, shellsAfterChange } from '#src/features/invocation/model/variable-changes.ts';
import type { VariableLookup } from '#src/features/invocation/model/word-value.ts';

/**
 * The programs that end the shell they run in.
 */
const ENDING = ['exit', 'return'];

/**
 * The most commands found before the scripts of wrappers are left unread. Each is walked from up to sixteen shells, so
 * a few nested `sh -c` would otherwise take longer than a hook may; a line an agent writes stays far below it.
 */
const MOST_COMMANDS = 2048;

/**
 * The shell with what a command hands a script it runs: its `NAME=value` prefixes, then the environment its wrappers
 * set, where a value that still holds an expansion is unknown.
 */
const startingShell = (shell: Shell, given: GivenEnvironment) => {
  return Array.reduce(Record.toEntries(given), shell, (current, [name, value]) => {
    return withVariable(current, name, Option.liftPredicate(value, Predicate.not(expandsInText)));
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
    wordText: (word) => {
      return expandedWord(word, lookup);
    },
  };
};

/**
 * The reading of every shell a line may leave: a part that may not run leaves the shell with and without it, a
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
      Option.firstSomeOf([shellAfterUnset(shell, call), changeDirectory(shell, call.lookup, call)]),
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
  afterList: afterPossibleList,
  afterUnread: (shell) => {
    return maybeForgetful(lostShell(shell));
  },
  childShell: startingShell,
  endsShell: (program) => {
    return Array.contains(ENDING, program);
  },
  evalShell: startingShell,
  expandedShell: shellAfterExpansions,
  mostCommands: MOST_COMMANDS,
  textReader: expandingReader,
};
