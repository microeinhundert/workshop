import { Array, Function, Option, pipe, Record, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import { builtinTaken, evaluatedText, evaluatesHere, evaluatesUnread, inCurrentShell, SOURCING } from '#src/features/invocation/model/current-shell.ts';
import { givenValue } from '#src/features/invocation/model/declarations.ts';
import { derivedScript } from '#src/features/invocation/model/derived-script.ts';
import { expandsInText } from '#src/features/invocation/model/expanded-text.ts';
import type { Wrapper } from '#src/features/invocation/model/invocation.ts';
import { type GivenEnvironment, type Outcome, settled, type TextReader, type Walk } from '#src/features/invocation/model/reading.ts';
import { assignVariables, resolveFrom, type Shell } from '#src/features/invocation/model/shell-state.ts';
import type { Unwrapped } from '#src/features/invocation/model/unwrapped.ts';
import { walkLookup } from '#src/features/invocation/model/walk-budget.ts';
import { recordRedirections, type Stage, walkApart, walkDerived } from '#src/features/invocation/model/walk.ts';
import { type VariableLookup, wordValue } from '#src/features/invocation/model/word-value.ts';
import { unwrap } from '#src/features/invocation/model/wrappers.ts';
import type { Assignment, SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';
import { commandWords, wordScripts } from '#src/features/syntax/model/traverse.ts';
import { wordExpands } from '#src/features/syntax/model/word-expansion.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * What walking a simple command gives: the shells after it, the command it runs when that is a command of its own, and
 * whether that command is a shell that reads its script from its input with none of its own, which a pipe into it may
 * give.
 */
export interface SimpleOutcome extends Outcome {
  readonly readsInput: boolean;
  readonly stage: Option.Option<Stage>;
}

/**
 * The shell at a command, how its variables and its words read there, and the walk that came to it.
 */
interface Scope {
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
 * The folder a command runs in: none on a remote host, the folder of `env -C` or `sudo -D`, or the shell's.
 */
const commandFolder = ({ shell, walk }: Scope, unwrapped: Unwrapped) => {
  if (walk.remote || unwrapped.remote) {
    return Option.none();
  }

  return Option.match(unwrapped.chdir, {
    onNone: () => {
      return shell.cwd;
    },
    onSome: (folder) => {
      if (expandsInText(folder)) {
        return Option.none<string>();
      }

      return resolveFrom(shell.cwd, folder);
    },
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
const argvValues = (command: SimpleCommand, unwrapped: Unwrapped, { lookup, reader }: Scope) => {
  return Array.map(unwrapped.argv, (text, index) => {
    return pipe(
      Array.get(command.words, unwrapped.consumed + index),
      Option.filter((word) => {
        return reader.wordText(word) === text;
      }),
      Option.flatMap((word) => {
        return wordValue(word, lookup);
      }),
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
const givenByWrappers = (command: SimpleCommand, unwrapped: Unwrapped, { lookup, reader }: Scope): GivenEnvironment => {
  const consumed = Array.take(command.words, unwrapped.consumed);

  return Record.map(unwrapped.env, (value, name) => {
    const text = `${name}=${value}`;

    return pipe(
      Array.findLast(consumed, (word) => {
        return reader.wordText(word) === text;
      }),
      Option.flatMap((word) => {
        return givenValue(word, text, lookup);
      }),
    );
  });
};

/**
 * What a command gives the script it runs beside what its shell holds: its prefixes, then what its wrappers set.
 */
const givenEnvironment = (command: SimpleCommand, unwrapped: Unwrapped, scope: Scope) => {
  return Struct.assign(givenPrefixes(command.assignments, scope.lookup), givenByWrappers(command, unwrapped, scope));
};

/**
 * The command an unwrapped command runs, in its folder and with its environment.
 */
const stageOf = (command: SimpleCommand, unwrapped: Unwrapped, scope: Scope): Stage => {
  const options = commandOptions(commandFolder(scope, unwrapped), commandEnvironment(command, unwrapped, scope), unwrapped.extendEnv);

  return {
    argv: unwrapped.argv,
    command: ChildProcess.make(Option.getOrElse(Array.head(unwrapped.argv), Function.constant('')), Array.drop(unwrapped.argv, 1), options),
    given: givenEnvironment(command, unwrapped, scope),
    values: argvValues(command, unwrapped, scope),
    words: Array.map(command.words, (word) => {
      return {
        expands: wordExpands(word),
        text: wordText(word),
      };
    }),
    wrappers: unwrapped.wrappers,
  };
};

/**
 * The builtins that move the shell, which leave it where it was when they fail.
 */
const MOVING = ['cd', 'popd', 'pushd'];

/**
 * The outcome of a command that is no script the walk parses again: the shells a builtin leaves (behind `command` or
 * `builtin` too), those after a script it sources or a function the line defined that moves, or the shell as it was.
 */
const commandOutcome = (command: SimpleCommand, unwrapped: Unwrapped, { lookup, shell, walk }: Scope): Outcome => {
  const { program, taken } = builtinTaken(unwrapped);
  const reading = walk.reading;

  if (!inCurrentShell(unwrapped)) {
    return settled([shell]);
  }

  if (Array.contains(SOURCING, program) || Array.contains(shell.movers, program)) {
    return settled(reading.afterUnread(shell));
  }

  const after = reading.afterBuiltin(shell, {
    args: Array.drop(command.words, unwrapped.consumed + taken),
    lookup,
    program,
    texts: Array.drop(unwrapped.argv, taken),
  });

  return {
    after,
    failed: Array.contains(MOVING, program) ? [shell] : after,
    succeeded: after,
  };
};

/**
 * Whether a command ends the shell it runs in, as the walk reads it.
 */
const endsShell = (unwrapped: Unwrapped, { reading }: Walk) => {
  return inCurrentShell(unwrapped) && reading.endsShell(builtinTaken(unwrapped).program);
};

/**
 * The outcome of a command that runs no command of its own: the shells after it, and no stage.
 */
export const stageless = (outcome: Outcome): SimpleOutcome => {
  return {
    ...outcome,
    readsInput: false,
    stage: Option.none(),
  };
};

/**
 * The outcome of a command of assignments alone, which fails only through a substitution in a value.
 */
const assignmentOutcome = (command: SimpleCommand, { lookup, shell }: Scope): Outcome => {
  const after = [assignVariables(shell, lookup, command.assignments)];

  const substitutes = Array.some(commandWords(command), (word) => {
    return Array.isReadonlyArrayNonEmpty(wordScripts(word));
  });

  return {
    after,
    failed: substitutes ? after : [],
    succeeded: after,
  };
};

/**
 * What walking the script a wrapper runs takes: the script's text and wrappers, and the shell it starts from.
 */
interface ScriptWalk {
  readonly derivation: {
    readonly text: string;
    readonly wrappers: readonly Wrapper[];
  };
  readonly scope: Scope;
}

/**
 * Walks the script a wrapper of a command runs, parsed again, from the shell the walk is in, or a child of it unless an
 * `eval` runs the script in it; gives the outcome of the command: that of the script for an `eval`, the shells after
 * something unread for an `eval` of a word whose value the walk does not know, else the shell as it was.
 */
const walkedScript = (command: SimpleCommand, unwrapped: Unwrapped, { derivation, scope }: ScriptWalk) => {
  const { lookup, shell, walk } = scope;
  const here = evaluatesHere(unwrapped);

  const text = Option.getOrElse(evaluatedText(command, unwrapped, lookup), Function.constant(derivation.text));
  const start = here ? walk.reading.evalShell : walk.reading.childShell;

  const outcome = walkDerived(walk, start(shell, givenEnvironment(command, unwrapped, scope)), {
    ...derivation,
    remote: unwrapped.remote,
    span: command.span,
    text,
  });

  if (!here) {
    return settled([shell]);
  }

  if (evaluatesUnread(command, unwrapped, lookup)) {
    return settled(walk.reading.afterUnread(shell));
  }

  return outcome;
};

/**
 * The scope of a command in a shell, once the shell expanded its words.
 */
const scopeIn = (command: SimpleCommand, before: Shell, walk: Walk): Scope => {
  const shell = walk.reading.expandedShell(before, command, walkLookup(walk, before));
  const lookup = walkLookup(walk, shell);

  return {
    lookup,
    reader: walk.reading.textReader(lookup),
    shell,
    walk,
  };
};

/**
 * Walks a simple command in a shell, past the substitutions in its words: its file redirections, then the command it
 * runs, behind its wrappers, or the script a wrapper runs, parsed again. A command of assignments alone sets the
 * shell's variables.
 */
const walkInShell = (command: SimpleCommand, scope: Scope): SimpleOutcome => {
  recordRedirections(scope.walk, command.redirections, scope);

  if (Array.isReadonlyArrayEmpty(command.words)) {
    return stageless(assignmentOutcome(command, scope));
  }

  const unwrapped = unwrap(Array.map(command.words, scope.reader.wordText));

  if (endsShell(unwrapped, scope.walk)) {
    return stageless(settled([]));
  }

  return Option.match(derivedScript(command, unwrapped, scope.reader), {
    onNone: () => {
      return {
        ...commandOutcome(command, unwrapped, scope),
        readsInput: unwrapped.runs === 'input',
        stage: Option.some(stageOf(command, unwrapped, scope)),
      };
    },
    onSome: (derivation) => {
      return stageless(
        walkedScript(command, unwrapped, {
          derivation,
          scope,
        }),
      );
    },
  });
};

/**
 * Walks a simple command from each of the shells it may run in: the substitutions in its words, once for all of them,
 * so that nested ones cost no more than their size, then the command itself, whose outcome stands at its shell's place.
 */
export const walkSimpleCommand = (command: SimpleCommand, shells: readonly Shell[], walk: Walk): readonly SimpleOutcome[] => {
  walkApart(walk, Array.flatMap(commandWords(command), wordScripts), shells);

  return Array.map(shells, (shell) => {
    return walkInShell(command, scopeIn(command, shell, walk));
  });
};
