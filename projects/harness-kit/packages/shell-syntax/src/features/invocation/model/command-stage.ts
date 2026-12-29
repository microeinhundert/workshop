import { Array, Function, HashMap, Option, pipe, Record, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import { givenValue } from '#src/features/invocation/model/declarations.ts';
import { expandsInText } from '#src/features/invocation/model/expanded-text.ts';
import { resolveFrom } from '#src/features/invocation/model/path-resolution.ts';
import type { ArgumentReader, GivenEnvironment, ScriptStart, Stage, TextReader, Walk } from '#src/features/invocation/model/reading.ts';
import type { Shell } from '#src/features/invocation/model/shell-state.ts';
import type { Unwrapped } from '#src/features/invocation/model/unwrapped.ts';
import { type VariableLookup, wordValue } from '#src/features/invocation/model/word-value.ts';
import type { Assignment, SimpleCommand, Word } from '#src/features/syntax/model/syntax-tree.ts';
import { isExpandedWord } from '#src/features/syntax/model/word-expansion.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * The shell at a command, how its variables, its words and its arguments read there, and the walk that came to it.
 */
export interface Scope {
  readonly argumentOf: ArgumentReader;
  readonly lookup: VariableLookup;
  readonly reader: TextReader;
  readonly shell: Shell;
  readonly walk: Walk;
}

/**
 * The environment the `NAME=value` prefixes of a command give it, element assignments (`a[0]=x`) aside, which bash
 * does not export; a value the walk cannot know keeps its source text.
 */
const prefixEnvironment = (assignments: readonly Assignment[], lookup: VariableLookup) => {
  const scalars = Array.filter(assignments, ({ subscript }) => {
    return Option.isNone(subscript);
  });

  return Record.fromEntries(
    Array.map(scalars, ({ name, value }): readonly [string, string] => {
      return [
        name,
        Option.getOrElse(wordValue(value, lookup), () => {
          return wordText(value);
        }),
      ];
    }),
  );
};

/**
 * The words the wrappers of a command consumed, by their text as the walk reads them, the last where two read alike.
 */
const wrapperWords = (command: SimpleCommand, unwrapped: Unwrapped, { reader }: Scope) => {
  return pipe(
    command.words,
    Array.take(unwrapped.consumed),
    Array.map((word): readonly [string, Word] => {
      return [reader.wordText(word), word];
    }),
    HashMap.fromIterable,
  );
};

/**
 * The folder the option of a wrapper names (`env -C`, `sudo -D`), as the shell hands it over: a `~` it starts with,
 * unquoted, is the home folder; none where the walk cannot know it.
 */
const namedFolder = (command: SimpleCommand, unwrapped: Unwrapped, scope: Scope) => {
  return Option.flatMap(unwrapped.chdir, (folder) => {
    if (expandsInText(folder)) {
      return Option.none();
    }

    return Option.match(HashMap.get(wrapperWords(command, unwrapped, scope), folder), {
      onNone: () => {
        return Option.some(folder);
      },
      onSome: scope.argumentOf,
    });
  });
};

/**
 * The folder a command runs in: none on a remote host or where a wrapper names it in a form the walk does not read, the
 * folder of `env -C` or `sudo -D`, or the shell's.
 */
const commandFolder = (command: SimpleCommand, unwrapped: Unwrapped, scope: Scope): Option.Option<string> => {
  const { shell, walk } = scope;

  if (walk.remote || unwrapped.remote || walk.reading.hidesFolder(unwrapped)) {
    return Option.none();
  }

  if (Option.isNone(unwrapped.chdir)) {
    return shell.cwd;
  }

  return Option.flatMap(namedFolder(command, unwrapped, scope), (folder) => {
    return resolveFrom(shell.cwd, folder);
  });
};

/**
 * The options of a command: the environment it adds to the inherited one (or replaces it with, after `env -i`), and its
 * folder when the walk knows it.
 */
const commandOptions = (cwd: Option.Option<string>, env: { readonly [name in string]: string }, extendEnv: boolean): ChildProcess.CommandOptions => {
  const withEnvironment = Record.isEmptyRecord(env)
    ? {
        extendEnv,
      }
    : {
        env,
        extendEnv,
      };

  return Option.match(cwd, {
    onNone: Function.constant(withEnvironment),
    onSome: (folder) => {
      return {
        ...withEnvironment,
        cwd: folder,
      };
    },
  });
};

/**
 * The value of each word of an unwrapped command's `argv`, read from the word the line wrote for it (the words a
 * wrapper consumed come before); none where the walk cannot know it, or where the wrapper rewrote the word.
 */
const argvValues = (command: SimpleCommand, unwrapped: Unwrapped, { argumentOf, reader }: Scope) => {
  return Array.map(unwrapped.argv, (text, index) => {
    return pipe(
      Array.get(command.words, unwrapped.consumed + index),
      Option.filter((word) => {
        return reader.wordText(word) === text;
      }),
      Option.flatMap(argumentOf),
    );
  });
};

/**
 * The environment an unwrapped command runs with beside the inherited one: its prefixes, then what its wrappers set.
 */
const commandEnvironment = (command: SimpleCommand, unwrapped: Unwrapped, { lookup }: Scope) => {
  return Struct.assign(prefixEnvironment(command.assignments, lookup), unwrapped.env);
};

/**
 * What the `NAME=value` prefixes of a command give the script it runs, none for a value the walk cannot know, appends
 * to (`NAME+=value`) or reads from an element assignment.
 */
const givenPrefixes = (assignments: readonly Assignment[], lookup: VariableLookup): GivenEnvironment => {
  return Record.fromEntries(
    Array.map(assignments, ({ append, name, subscript, value }): readonly [string, Option.Option<string>] => {
      const replaces = !append && Option.isNone(subscript);

      return [name, replaces ? wordValue(value, lookup) : Option.none()];
    }),
  );
};

/**
 * What the wrappers of a command give the script it runs (`env NAME=value`), each value read from the word the line
 * wrote for it: none where the walk cannot know it, or finds no such word.
 */
const givenByWrappers = (command: SimpleCommand, unwrapped: Unwrapped, scope: Scope): GivenEnvironment => {
  const words = wrapperWords(command, unwrapped, scope);

  return Record.map(unwrapped.env, (value, name) => {
    const text = `${name}=${value}`;

    return Option.flatMap(HashMap.get(words, text), (word) => {
      return givenValue(word, text, scope.lookup);
    });
  });
};

/**
 * What a command hands the script it runs: beside what its shell holds, its prefixes, then what its wrappers set, and
 * the folder it runs in.
 */
export const scriptStart = (command: SimpleCommand, unwrapped: Unwrapped, scope: Scope): ScriptStart => {
  return {
    folder: commandFolder(command, unwrapped, scope),
    given: () => {
      return Struct.assign(givenPrefixes(command.assignments, scope.lookup), givenByWrappers(command, unwrapped, scope));
    },
  };
};

/**
 * The command an unwrapped command runs, in its folder and with its environment.
 */
export const stageOf = (command: SimpleCommand, unwrapped: Unwrapped, scope: Scope): Stage => {
  const start = scriptStart(command, unwrapped, scope);
  const options = commandOptions(start.folder, commandEnvironment(command, unwrapped, scope), unwrapped.extendEnv);

  return {
    ...start,
    argv: unwrapped.argv,
    command: ChildProcess.make(Option.getOrElse(Array.head(unwrapped.argv), Function.constant('')), Array.drop(unwrapped.argv, 1), options),
    span: command.span,
    values: argvValues(command, unwrapped, scope),
    words: Array.map(command.words, (word) => {
      return {
        expands: isExpandedWord(word),
        text: wordText(word),
      };
    }),
    wrappers: unwrapped.wrappers,
  };
};
