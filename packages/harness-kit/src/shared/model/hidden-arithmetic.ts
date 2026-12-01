import { LookupTable } from '@studio/effect-kit';
import { allPipelines, type Command, type Invocation, programName, type Script, type Word } from '@studio/shell-syntax';
import { Array, Boolean, Function, Match, Option, pipe, Predicate, Result, String, Struct } from 'effect';

import { commandArgv, standardCommands } from '#src/shared/model/command-words.ts';

/**
 * An array subscript holding a command substitution, `[` followed by `$(` or a backtick: arithmetic evaluation of a
 * value holding one runs it, even when the value came from single quotes, which no parser expands.
 */
const HIDDEN_SUBSCRIPT = /\[[^\]]*(?:\$\(|`)/u;

/**
 * An arithmetic expansion in a word's source text: `$((…))` or the old `$[…]`.
 */
const ARITHMETIC_EXPANSION = /\$\(\(|\$\[/u;

/**
 * An option cluster of `declare`, `typeset` or `local` that gives the integer attribute: `-i`, `-ai`.
 */
const INTEGER_OPTION = /^-[A-Za-z]*i/u;

/**
 * The comparisons of `[[ … ]]` that evaluate both operands as arithmetic.
 */
const ARITHMETIC_TESTS = ['-eq', '-ne', '-lt', '-le', '-gt', '-ge'];

/**
 * Whether some argument is one of the given words.
 */
const hasArgument = (words: readonly string[]) => {
  return (args: readonly string[]) => {
    return Array.some(args, (arg) => {
      return Array.contains(words, arg);
    });
  };
};

/**
 * Whether some argument is an option that gives the integer attribute.
 */
const hasIntegerOption = (args: readonly string[]) => {
  return Array.some(args, (arg) => {
    return INTEGER_OPTION.test(arg);
  });
};

/**
 * The programs that evaluate their arguments as arithmetic or as subscripted names, by when they do: `let`, `unset` and
 * `read` always, `declare`, `typeset` and `local` with the integer attribute, `printf` with `-v`, `[[ … ]]` with an
 * arithmetic comparison.
 */
const EVALUATING_PROGRAMS = LookupTable.make({
  '[[': hasArgument(ARITHMETIC_TESTS),
  declare: hasIntegerOption,
  let: Function.constTrue,
  local: hasIntegerOption,
  printf: hasArgument(['-v']),
  read: Function.constTrue,
  typeset: hasIntegerOption,
  unset: Function.constTrue,
});

/**
 * Whether a command's words evaluate their arguments as arithmetic or as subscripted names.
 */
const evaluatesArguments = (argv: readonly string[]) => {
  return Option.exists(Array.head(argv), (program) => {
    return Option.exists(LookupTable.lookup(EVALUATING_PROGRAMS, programName(program)), (evaluates) => {
      return evaluates(Array.drop(argv, 1));
    });
  });
};

/**
 * The words a command holds itself: a simple command's assignment values and words, the arithmetic of an arithmetic
 * command and of a C-style `for` header.
 */
const ownWords = (command: Command): readonly Word[] => {
  return Match.value(command).pipe(
    Match.tag('SimpleCommand', ({ assignments, words }) => {
      return [...Array.map(assignments, Struct.get('value')), ...words];
    }),
    Match.tag('ArithmeticCommand', ({ expression }) => {
      return [expression];
    }),
    Match.tag('ArithmeticFor', ({ header }) => {
      return [header];
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The source texts of the words of every command of a script and of the scripts it nests, and whether one of those
 * commands is an arithmetic command or a C-style `for` loop.
 */
const scriptWords = (script: Script, source: string) => {
  const commands = Array.flatMap(allPipelines(script), Struct.get('commands'));

  return {
    arithmetic: Array.some(commands, Predicate.or(Predicate.isTagged('ArithmeticCommand'), Predicate.isTagged('ArithmeticFor'))),
    texts: Array.map(Array.flatMap(commands, ownWords), ({ span }) => {
      return pipe(source, String.slice(span.start, span.end));
    }),
  };
};

/**
 * The text of a value a command line evaluates as arithmetic that holds a command substitution in an array subscript
 * (`let 'a[$(id)]'`, `x='a[$(id)]'; (( x ))`), which bash runs although no parser reads it as one: when the line
 * evaluates arithmetic at all (an arithmetic command or expansion, or `let`, `unset`, `read`, `declare -i`, `printf
 * -v`, `[[ … -eq … ]]`), the first word, or argument of an evaluating command, whose text holds `[` then `$(` or a
 * backtick. None for any other line.
 */
export const hiddenArithmetic = (script: Script, source: string, found: readonly Invocation[]) => {
  const words = scriptWords(script, source);

  const evaluating = pipe(
    Array.flatMap(found, ({ command }) => {
      return standardCommands(command);
    }),
    Array.filterMap((command) => {
      const argv = commandArgv(command);

      if (!evaluatesArguments(argv)) {
        return Result.failVoid;
      }

      return Result.succeed(argv);
    }),
  );

  const evaluates = Boolean.some([
    words.arithmetic,
    Array.isReadonlyArrayNonEmpty(evaluating),
    Array.some(words.texts, (text) => {
      return ARITHMETIC_EXPANSION.test(text);
    }),
  ]);

  return pipe(
    [...words.texts, ...Array.flatten(evaluating)],
    Array.findFirst((text) => {
      return HIDDEN_SUBSCRIPT.test(text);
    }),
    Option.filter(Function.constant(evaluates)),
  );
};
