import { type AnyRedirection, type Command, programName, redirectionWords, type Span, type Word, wordScripts, wordText } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, pipe, Predicate, Result, String } from 'effect';

/**
 * The programs whose arguments are the text they print, which a pipe feeds the next command.
 */
const TEXT_PROGRAMS = ['echo', 'printf'];

/**
 * Whether a redirection hands its command text or a file as input: a heredoc, a here-string, `<` or `<>`.
 */
const readsInput = (redirection: AnyRedirection) => {
  if (!Predicate.isTagged(redirection, 'Redirection')) {
    return true;
  }

  return Array.contains(['<', '<>'], redirection.operator);
};

/**
 * The words of a command that carry text or a file name into an interpreter that reads its code from its input: those
 * of its input redirections (a process substitution after `<`, a here-string, an unquoted heredoc body) and, for `echo`
 * and `printf`, its arguments.
 */
const inputWords = (command: Command) => {
  if (Predicate.isTagged(command, 'FunctionDefinition')) {
    return [];
  }

  const redirected = Array.flatMap(Array.filter(command.redirections, readsInput), redirectionWords);

  if (!Predicate.isTagged(command, 'SimpleCommand')) {
    return redirected;
  }

  const printed = pipe(
    Array.head(command.words),
    Option.exists((first) => {
      return Array.contains(TEXT_PROGRAMS, programName(wordText(first)));
    }),
  );

  return [...redirected, ...(printed ? Array.drop(command.words, 1) : [])];
};

/**
 * A read of a variable in a text: `$NAME`, `${NAME}`, `${NAME:-x}`.
 */
const VARIABLE_READ = /\$\{?([A-Za-z_]\w*)/gu;

/**
 * The names of the variables a text reads.
 */
const variablesRead = (text: string) => {
  return pipe(
    text,
    String.matchAll(VARIABLE_READ),
    Array.fromIterable,
    Array.filterMap(([, name]) => {
      if (Predicate.isUndefined(name)) {
        return Result.failVoid;
      }

      return Result.succeed(name);
    }),
  );
};

/**
 * A read of a variable through another one's value, which may name any variable of the line: `${!NAME}`.
 */
const INDIRECT_READ = /\$\{!/u;

/**
 * The builtins whose `NAME=value` arguments assign a variable: `export B=$A`, `readonly B=$A`.
 */
const DECLARATION_BUILTINS: readonly string[] = ['export', 'readonly', 'local', 'declare', 'typeset'];

/**
 * The name a `NAME=value` or `NAME+=value` argument of a declaration builtin assigns.
 */
const DECLARED_NAME = /^([A-Za-z_]\w*)\+?=/u;

/**
 * A variable a line assigns: its name, and the word that gives its value (for a declaration builtin, the whole
 * `NAME=value` argument, whose reads and substitutions are its value's).
 */
interface LineAssignment {
  readonly name: string;
  readonly value: Word;
}

/**
 * The `NAME=value` arguments of a declaration builtin, as the variables they assign; none for another command.
 */
const declaredAssignments = (words: readonly Word[]): readonly LineAssignment[] => {
  const declares = Option.exists(Array.head(words), (first) => {
    return Array.contains(DECLARATION_BUILTINS, wordText(first));
  });

  if (!declares) {
    return [];
  }

  return Array.flatMap(Array.drop(words, 1), (word) => {
    return pipe(
      wordText(word),
      String.match(DECLARED_NAME),
      Option.flatMap((match) => {
        return Array.get(match, 1);
      }),
      Option.map((name) => {
        return {
          name,
          value: word,
        };
      }),
      Option.toArray,
    );
  });
};

/**
 * The assignments of the commands of a line: their `NAME=value` prefixes and the arguments of their declaration
 * builtins.
 */
const lineAssignments = (commands: readonly Command[]): readonly LineAssignment[] => {
  return Array.flatMap(commands, (command) => {
    if (!Predicate.isTagged(command, 'SimpleCommand')) {
      return [];
    }

    return [...command.assignments, ...declaredAssignments(command.words)];
  });
};

/**
 * The names of the variables a text reads: those it names, or with an indirect read every variable the line assigns.
 */
const namesRead = (text: string, assignments: readonly LineAssignment[]) => {
  if (INDIRECT_READ.test(text)) {
    return Array.map(assignments, ({ name }) => {
      return name;
    });
  }

  return variablesRead(text);
};

/**
 * The assigned values of the commands of a line whose variable the given text reads, and those of the variables these
 * values read in turn (`X=$(base64 -d p)` for `echo "$X"`, and through `Y=$X`, `export Y=$X` or `${!R}` for
 * `echo "$Y"`); `followed` holds the
 * names already read, so a cycle (`A=$B; B=$A`) ends.
 */
const readAssignments = (commands: readonly Command[], text: string, followed: readonly string[] = []): readonly Word[] => {
  const assignments = lineAssignments(commands);
  const names = Array.difference(Array.dedupe(namesRead(text, assignments)), followed);

  if (Array.isReadonlyArrayEmpty(names)) {
    return [];
  }

  const values = Array.filterMap(assignments, ({ name, value }) => {
    if (!Array.contains(names, name)) {
      return Result.failVoid;
    }

    return Result.succeed(value);
  });

  return [...values, ...readAssignments(commands, Array.join(Array.map(values, wordText), '\n'), [...followed, ...names])];
};

/**
 * The spans of the substitutions (`$(…)`, a backtick, `<(…)`) of a line whose output may become the input of an
 * interpreter that reads its code from its input: those in the words that carry text into one (`inputWords`), and those
 * assigned to a variable such a word reads. A substitution that only gives an argument (`x=$(git rev-parse HEAD);
 * python3 - "$x"`) is none of them.
 */
export const feedingSubstitutions = (commands: readonly Command[]): readonly Span[] => {
  const words = Array.flatMap(commands, inputWords);
  const text = Array.join(Array.map(words, wordText), '\n');

  return pipe(
    [...words, ...readAssignments(commands, text)],
    Array.flatMap(wordScripts),
    Array.map(({ span }) => {
      return span;
    }),
  );
};
