import { Array, Function, Match, Option, pipe, Record, Schema, String, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import { shellAfterBuiltin } from '#src/features/invocation/model/builtin-shell.ts';
import { commandChildShell } from '#src/features/invocation/model/child-shell.ts';
import { builtinTaken, evaluatedText, evaluatesHere, inCurrentShell, shellAfterScript, SOURCING } from '#src/features/invocation/model/current-shell.ts';
import { Wrapper } from '#src/features/invocation/model/invocation.ts';
import { heldInput, scriptOutput } from '#src/features/invocation/model/produced-text.ts';
import { assignVariables, lostShell, resolveFrom, type Shell, variableLookup } from '#src/features/invocation/model/shell-state.ts';
import type { Unwrapped } from '#src/features/invocation/model/unwrapped.ts';
import { recordRedirections, type Stage, type Walk, walkApart, walkDerived } from '#src/features/invocation/model/walk.ts';
import { programName, type VariableLookup, wordValue } from '#src/features/invocation/model/word-value.ts';
import { SHELLS, unwrap } from '#src/features/invocation/model/wrappers.ts';
import { type Assignment, ProcessSubstitution, type SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';
import { commandWords, wordScripts } from '#src/features/syntax/model/traverse.ts';
import { wordExpands } from '#src/features/syntax/model/word-expansion.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * What walking a simple command gives: the shell after it, the command it runs when that is a command of its own, and
 * whether that command is a shell that reads its script from its input with none of its own, which a pipe into it may
 * give.
 */
export interface SimpleOutcome {
  readonly readsInput: boolean;
  readonly shell: Shell;
  readonly stage: Option.Option<Stage>;
}

/**
 * The shell at a command, and how its variables read there.
 */
interface Scope {
  readonly lookup: VariableLookup;
  readonly remote: boolean;
  readonly shell: Shell;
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
 * Whether the text of a word still holds an expansion or a substitution (`$X`, `$(…)`, a backtick), which the walk
 * keeps as written where it cannot know its value.
 */
const expandsInText = (text: string) => {
  return pipe(text, String.includes('$')) || pipe(text, String.includes('`'));
};

/**
 * The folder a command runs in: none on a remote host, the folder of `env -C` or `sudo -D`, or the shell's.
 */
const commandFolder = ({ remote, shell }: Scope, unwrapped: Unwrapped) => {
  if (remote || unwrapped.remote) {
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
const argvValues = (command: SimpleCommand, unwrapped: Unwrapped, lookup: VariableLookup) => {
  return Array.map(unwrapped.argv, (text, index) => {
    return pipe(
      Array.get(command.words, unwrapped.consumed + index),
      Option.filter((word) => {
        return wordText(word) === text;
      }),
      Option.flatMap((word) => {
        return wordValue(word, lookup);
      }),
    );
  });
};

/**
 * The command an unwrapped command runs, in its folder and with its environment.
 */
const stageOf = (command: SimpleCommand, unwrapped: Unwrapped, scope: Scope): Stage => {
  const env = Struct.assign(prefixEnvironment(command.assignments, scope.lookup), unwrapped.env);

  const options = commandOptions(commandFolder(scope, unwrapped), env, unwrapped.extendEnv);

  return {
    argv: unwrapped.argv,
    command: ChildProcess.make(Option.getOrElse(Array.head(unwrapped.argv), Function.constant('')), Array.drop(unwrapped.argv, 1), options),
    values: argvValues(command, unwrapped, scope.lookup),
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
 * The input script a shell's own operand gives it: the output of the process substitution of `bash <(echo …)`.
 */
const substitutedInput = (command: SimpleCommand, unwrapped: Unwrapped) => {
  return pipe(
    Option.liftPredicate(unwrapped, ({ argv, runs }) => {
      return runs === 'command' && Array.contains(SHELLS, programName(Option.getOrElse(Array.head(argv), Function.constant(''))));
    }),
    Option.flatMap(({ consumed }) => {
      return Array.get(command.words, consumed + 1);
    }),
    Option.flatMap((word) => {
      return Array.head(word.parts);
    }),
    Option.filter(Schema.is(ProcessSubstitution)),
    Option.flatMap(({ script }) => {
      return scriptOutput(script);
    }),
  );
};

/**
 * The script a shell reads as its input when the line holds it: its heredoc or here-string when it reads its input, or
 * the output of the process substitution it runs as a file.
 */
const shellInput = (command: SimpleCommand, unwrapped: Unwrapped) => {
  const held = Match.value(unwrapped.runs).pipe(
    Match.when('input', () => {
      return heldInput(command);
    }),
    Match.whenOr('command', 'script', () => {
      return Option.none<string>();
    }),
    Match.exhaustive,
  );

  return Option.orElse(held, () => {
    return substitutedInput(command, unwrapped);
  });
};

/**
 * The script a command runs that the walk parses again, with the wrapper that runs it: the string of `sh -c` or
 * `eval`, a shell's heredoc or here-string, or the output of a process substitution a shell runs.
 */
const derivedScript = (command: SimpleCommand, unwrapped: Unwrapped) => {
  return Match.value(unwrapped.runs).pipe(
    Match.when('script', () => {
      return Option.map(Array.head(unwrapped.argv), (text) => {
        return {
          text,
          wrappers: unwrapped.wrappers,
        };
      });
    }),
    Match.whenOr('command', 'input', () => {
      return Option.map(shellInput(command, unwrapped), (text) => {
        return {
          text,
          wrappers: Array.append(
            unwrapped.wrappers,
            Wrapper.make({
              argv: Array.take(unwrapped.argv, 1),
              runs: 'input',
            }),
          ),
        };
      });
    }),
    Match.exhaustive,
  );
};

/**
 * The shell after a command (behind `command` or `builtin` too): lost after a script it sources or a function the line
 * defined that moves, changed by a builtin that changes it in place (`shellAfterBuiltin`), or as it was.
 */
const shellAfter = (command: SimpleCommand, unwrapped: Unwrapped, { lookup, shell }: Scope) => {
  const { program, taken } = builtinTaken(unwrapped);

  if (!inCurrentShell(unwrapped)) {
    return shell;
  }

  if (Array.contains(SOURCING, program) || Array.contains(shell.movers, program)) {
    return lostShell(shell);
  }

  return shellAfterBuiltin(shell, lookup, {
    args: Array.drop(command.words, unwrapped.consumed + taken),
    program,
    texts: Array.drop(unwrapped.argv, taken),
  });
};

/**
 * The outcome of a command that runs no command of its own: the shell after it, and no stage.
 */
const unchanged = (shell: Shell): SimpleOutcome => {
  return {
    readsInput: false,
    shell,
    stage: Option.none(),
  };
};

/**
 * What walking the script a wrapper runs takes: the script's text and wrappers, the shell it starts from and the walk.
 */
interface ScriptWalk {
  readonly derivation: {
    readonly text: string;
    readonly wrappers: readonly Wrapper[];
  };
  readonly scope: Scope;
  readonly walk: Walk;
}

/**
 * Walks the script a wrapper of a command runs, parsed again, from the shell the walk is in (a child of it, with what
 * the shell exported and the command's prefixes, `commandChildShell`, unless an `eval` runs the script in it); gives
 * the outcome of the command, with the shell after it (`shellAfterScript`).
 */
const walkedScript = (command: SimpleCommand, unwrapped: Unwrapped, { derivation, scope, walk }: ScriptWalk) => {
  const { lookup, shell } = scope;

  const text = Option.getOrElse(evaluatedText(command, unwrapped, lookup), Function.constant(derivation.text));

  const start = evaluatesHere(unwrapped)
    ? shell
    : commandChildShell(shell, walk.location, {
        assignments: command.assignments,
        lookup,
      });

  const after = walkDerived(walk, start, {
    ...derivation,
    remote: unwrapped.remote,
    span: command.span,
    text,
  });

  return unchanged(
    shellAfterScript(command, unwrapped, {
      after,
      lookup,
      shell,
    }),
  );
};

/**
 * Walks a simple command: the substitutions in its words, its file redirections, then the command it runs, behind its
 * wrappers, or the script a wrapper runs, parsed again. A command of assignments alone sets the shell's variables.
 */
export const walkSimpleCommand = (command: SimpleCommand, shell: Shell, walk: Walk): SimpleOutcome => {
  const scope = {
    lookup: variableLookup(shell, walk.location),
    remote: walk.remote,
    shell,
  };

  walkApart(walk, Array.flatMap(commandWords(command), wordScripts), shell);
  recordRedirections(walk, command.redirections, scope);

  if (Array.isReadonlyArrayEmpty(command.words)) {
    return unchanged(assignVariables(shell, scope.lookup, command.assignments));
  }

  const unwrapped = unwrap(Array.map(command.words, wordText));

  return Option.match(derivedScript(command, unwrapped), {
    onNone: () => {
      return {
        readsInput: unwrapped.runs === 'input',
        shell: shellAfter(command, unwrapped, scope),
        stage: Option.some(stageOf(command, unwrapped, scope)),
      };
    },
    onSome: (derivation) => {
      return walkedScript(command, unwrapped, {
        derivation,
        scope,
        walk,
      });
    },
  });
};
