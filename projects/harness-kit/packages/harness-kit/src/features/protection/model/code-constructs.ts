import { allPipelines, type AnyRedirection, type ArithmeticPart, type Command, commandWords, type DoubleQuotedPart, programName, type Script, SHELLS, type SimpleCommand, type Word, type WordPart } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Boolean, Function, Match, Option, pipe, Predicate, Result, String, Struct } from 'effect';

import { literalText } from '#src/features/protection/model/evaluated-text.ts';
import type { Binding } from '#src/features/protection/model/line-bindings.ts';
import { type Unresolved, unresolvedWhen } from '#src/features/protection/model/write-resolution.ts';

/**
 * The words that run the next word as a builtin: `builtin eval`, `command source`.
 */
const BUILTIN_WRAPPERS = ['builtin', 'command'];

/**
 * A cluster of a shell's short options that holds `c`, which runs its operand as a script: `-c`, `-lc`.
 */
const SCRIPT_OPTION = /^-[A-Za-z]*c[A-Za-z]*$/u;

/**
 * The variables whose values bash runs as code or reads a file of code from: `PS4` under `set -x`, `BASH_ENV` in a
 * child shell, the prompts and `PROMPT_COMMAND`.
 */
const CODE_VARIABLES = ['BASH_ENV', 'ENV', 'PROMPT_COMMAND', 'PS0', 'PS1', 'PS2', 'PS4'];

/**
 * The `trap` arguments that keep no command: a reset, a listing, the end of options.
 */
const TRAP_QUERIES = ['-', '-l', '-p', '--'];

/**
 * Whether a command is a simple command.
 */
const isSimpleCommand = (node: Command): node is SimpleCommand => {
  return Predicate.isTagged(node, 'SimpleCommand');
};

/**
 * Whether some word parts hold an expansion or a substitution, inside double quotes too; every kind of part is named,
 * so that a new one fails the type check instead of reading as text.
 */
const holdsExpansion = (parts: readonly (ArithmeticPart | DoubleQuotedPart | WordPart)[]): boolean => {
  return Array.some(parts, (part) => {
    return Match.value(part).pipe(
      Match.tag('DoubleQuoted', ({ parts: inner }) => {
        return holdsExpansion(inner);
      }),
      Match.tag('ArrayValue', ({ elements }) => {
        return Array.some(elements, ({ parts: inner }) => {
          return holdsExpansion(inner);
        });
      }),
      Match.tag('AnsiCQuoted', 'Escaped', 'Literal', 'SingleQuoted', Function.constFalse),
      Match.tag('Arithmetic', 'CommandSubstitution', 'Parameter', 'ProcessSubstitution', Function.constTrue),
      Match.exhaustive,
    );
  });
};

/**
 * Whether a word holds an expansion or a substitution.
 */
export const wordExpands = ({ parts }: Word) => {
  return holdsExpansion(parts);
};

/**
 * The plain text of a word, a space for each expansion.
 */
const plainText = ({ parts }: Word) => {
  return literalText(parts);
};

/**
 * Whether a redirection feeds its command text that holds an expansion: an unquoted heredoc whose body expands one, or a
 * here-string that does.
 */
const feedsExpansion = (redirection: AnyRedirection) => {
  return Match.valueTags(redirection, {
    Heredoc: ({ parts, quoted }) => {
      return !quoted && holdsExpansion(parts);
    },
    HereString: ({ word }) => {
      return wordExpands(word);
    },
    Redirection: Function.constFalse,
  });
};

/**
 * Whether a simple command's words or input hold an expansion.
 */
const commandExpands = (command: SimpleCommand) => {
  return Boolean.some([Array.some(command.words, wordExpands), Array.some(command.redirections, feedsExpansion)]);
};

/**
 * The shell a simple command names, as written, and its words after it, if one of its words names a shell.
 */
const fromShell = (command: SimpleCommand) => {
  return pipe(
    Array.findFirstIndex(command.words, (word) => {
      return Array.contains(SHELLS, programName(plainText(word)));
    }),
    Option.flatMap((index) => {
      return Option.map(Array.get(command.words, index), (word) => {
        return {
          after: Array.drop(command.words, index + 1),
          shell: plainText(word),
        };
      });
    }),
  );
};

/**
 * Why a shell in a simple command runs text an expansion builds: a script given with `-c` that holds one, or, without
 * `-c`, a heredoc or here-string that does.
 */
const shellProblem = (command: SimpleCommand): Option.Option<Unresolved> => {
  return Option.flatMap(fromShell(command), ({ after, shell }) => {
    const scripted = Array.some(after, (word) => {
      return SCRIPT_OPTION.test(plainText(word));
    });

    if (!scripted) {
      return unresolvedWhen(Array.some(command.redirections, feedsExpansion), {
        text: shell,
        why: 'the heredoc or here-string it runs as its script holds an expansion, whose value bash runs as code',
      });
    }

    return unresolvedWhen(Array.some(after, wordExpands), {
      text: `${shell} -c`,
      why: 'its script holds an expansion, whose value bash runs as code',
    });
  });
};

/**
 * Whether a `trap` keeps a command to run later, given its arguments' plain text.
 */
const keepsTrap = (args: readonly string[]) => {
  return Option.exists(Array.head(args), (action) => {
    return !Array.contains(TRAP_QUERIES, action);
  });
};

/**
 * Why a builtin evaluates text as code in the line's own shell, by name, given its arguments' plain text: `eval`,
 * `source` or `.`, a `trap` that keeps a command, an `alias` that defines one.
 */
const builtinProblem = (program: string, args: readonly string[]): Option.Option<string> => {
  return Match.value(program).pipe(
    Match.when('eval', () => {
      return Option.some('it runs its arguments as code in the line’s own shell');
    }),
    Match.whenOr('source', '.', () => {
      return Option.some('it runs the commands of a file in the line’s own shell');
    }),
    Match.when('trap', () => {
      return Option.liftPredicate('it keeps a command to run later', Function.constant(keepsTrap(args)));
    }),
    Match.when('alias', () => {
      const defines = Array.some(args, String.includes('='));

      return Option.liftPredicate('it defines text bash runs as a command later', Function.constant(defines));
    }),
    Match.orElse(() => {
      return Option.none<string>();
    }),
  );
};

/**
 * Why the builtin a simple command runs, behind `builtin` or `command` too, evaluates text as code.
 */
const runBuiltinProblem = (command: SimpleCommand): Option.Option<Unresolved> => {
  const run = Array.dropWhile(command.words, (word) => {
    return Array.contains(BUILTIN_WRAPPERS, plainText(word));
  });

  return Option.flatMap(Array.head(run), (first) => {
    const program = plainText(first);

    return Option.map(builtinProblem(program, Array.map(Array.drop(run, 1), plainText)), (why) => {
      return {
        text: program,
        why,
      };
    });
  });
};

/**
 * Why a pipe into a shell runs text an expansion builds: the command before the shell prints or feeds it one.
 */
const pipeProblems = (commands: readonly Command[]): readonly Unresolved[] => {
  return Array.filterMap(commands, (command, index) => {
    const fed = pipe(Array.get(commands, index - 1), Option.filter(isSimpleCommand), Option.exists(commandExpands));

    const shell = pipe(Option.liftPredicate(command, isSimpleCommand), Option.flatMap(fromShell), Option.filter(Function.constant(index > 0 && fed)));

    return Result.map(Result.fromOption(shell, Function.constVoid), ({ shell: name }): Unresolved => {
      return {
        text: `| ${name}`,
        why: 'the shell runs what the command before it prints, which holds an expansion',
      };
    });
  });
};

/**
 * Whether some word parts hold bash 5.3's `${ …; }` or `${| …; }`, which runs its commands in the line's own shell,
 * where they may change its variables and folder.
 */
const holdsShellSubstitution = (parts: readonly (ArithmeticPart | DoubleQuotedPart | WordPart)[]): boolean => {
  return Array.some(parts, (part) => {
    return Match.value(part).pipe(
      Match.tag('CommandSubstitution', ({ text }) => {
        return pipe(text, String.startsWith('${'));
      }),
      Match.tag('DoubleQuoted', 'Arithmetic', 'Parameter', ({ parts: inner }) => {
        return holdsShellSubstitution(inner);
      }),
      Match.tag('ArrayValue', ({ elements }) => {
        return Array.some(elements, ({ parts: inner }) => {
          return holdsShellSubstitution(inner);
        });
      }),
      Match.tag('AnsiCQuoted', 'Escaped', 'Literal', 'ProcessSubstitution', 'SingleQuoted', Function.constFalse),
      Match.exhaustive,
    );
  });
};

/**
 * Why a command runs a bash 5.3 `${ …; }` in its words.
 */
const substitutionProblem = (command: Command): Option.Option<Unresolved> => {
  const found = Array.some(commandWords(command), ({ parts }) => {
    return holdsShellSubstitution(parts);
  });

  return unresolvedWhen(found, {
    text: `\${ …; }`,
    why: 'it runs commands in the line’s own shell, where they may change its variables and folder',
  });
};

/**
 * Why a command of a script runs data as code or in a way the guards cannot follow: a `${ …; }` in its words, and for a
 * simple command a builtin that evaluates text or a shell that runs text an expansion builds.
 */
const commandProblems = (command: Command): readonly Unresolved[] => {
  const simple = Option.match(Option.liftPredicate(command, isSimpleCommand), {
    onNone: Function.constant([]),
    onSome: (found) => {
      return [runBuiltinProblem(found), shellProblem(found)];
    },
  });

  return Array.getSomes([substitutionProblem(command), ...simple]);
};

/**
 * Why a binding of a variable makes bash run code or move `cd` elsewhere.
 */
const variableProblem = (name: string): Option.Option<Unresolved> => {
  return Match.value(name).pipe(
    Match.when('CDPATH', () => {
      return Option.some({
        text: name,
        why: 'it changes the folder `cd` goes to',
      });
    }),
    Match.orElse(() => {
      return unresolvedWhen(Array.contains(CODE_VARIABLES, name), {
        text: name,
        why: 'bash runs its value as code',
      });
    }),
  );
};

/**
 * What a script runs as code that the guards cannot read, wherever it lies in the script: `eval`, `source`, a `trap` or
 * `alias` that keeps code, a shell given a script, heredoc, here-string or pipe that an expansion builds, a
 * `${ …; }`, and a binding of a variable bash runs as code (`PS4`, `BASH_ENV`) or that moves `cd` (`CDPATH`).
 */
export const scriptProblems = (script: Script, bindings: readonly Binding[]): readonly Unresolved[] => {
  const commands = Array.flatMap(allPipelines(script), (pipeline) => {
    return [...Array.flatMap(pipeline.commands, commandProblems), ...pipeProblems(pipeline.commands)];
  });

  const names = Array.dedupe(Array.map(bindings, Struct.get('name')));

  return [...commands, ...Array.getSomes(Array.map(names, variableProblem))];
};
