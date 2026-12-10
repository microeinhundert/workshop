import { Array, Function, Option, pipe, Predicate, String } from 'effect';

/**
 * How a program's argument list reads: what counts as an option, the options that take a value, and the forms an option
 * may be written in.
 */
export interface ArgumentGrammar {
  /**
   * Whether a short value option may carry its value in the same word (`-XPATCH`, `-ccore.x=y`).
   */
  readonly attached: boolean;
  /**
   * Whether a word of short options is a cluster of them (`-Av` is `-A` and `-v`, `-iX PUT` is `-i` and `-X PUT`).
   */
  readonly clusters: boolean;
  readonly isOption: Predicate.Predicate<string>;
  /**
   * Whether the first operand ends the options, as it does for the subcommand of a program: every word from it on is
   * an operand, unread.
   */
  readonly stopsAtOperand: boolean;
  /**
   * The options that take a value, in the next word, or after `=` for a long one.
   */
  readonly valueOptions: readonly string[];
}

/**
 * One option as written: its name (`-X`, `--method`) and its value; none for a flag, or when the words end before it.
 */
export interface ParsedOption {
  readonly name: string;
  readonly value: Option.Option<string>;
}

/**
 * An argument list read under a grammar: its options in the order written, and its operands.
 */
export interface ParsedArguments {
  readonly operands: readonly string[];
  readonly options: readonly ParsedOption[];
}

/**
 * The word that ends a program's options.
 */
const END_OF_OPTIONS = '--';

/**
 * What an option word gives: the options it holds and the words after it.
 */
interface OptionStep {
  readonly options: readonly ParsedOption[];
  readonly rest: readonly string[];
}

/**
 * The grammar of a program whose options start with `-`, with the given options taking a value; its forms are the ones
 * `form` turns on, and none by default: a value in the next word (or after `=` for a long option), no clusters, options
 * and operands in any order.
 */
export const argumentGrammar = (valueOptions: readonly string[], form: Partial<Pick<ArgumentGrammar, 'attached' | 'clusters' | 'stopsAtOperand'>> = {}): ArgumentGrammar => {
  return {
    attached: form.attached ?? false,
    clusters: form.clusters ?? false,
    isOption: pipe(String.startsWith('-'), Predicate.and(String.isNonEmpty)),
    stopsAtOperand: form.stopsAtOperand ?? false,
    valueOptions,
  };
};

/**
 * The step of a flag: an option without a value.
 */
const flagStep = (name: string, rest: readonly string[]): OptionStep => {
  return {
    options: [
      {
        name,
        value: Option.none(),
      },
    ],
    rest,
  };
};

/**
 * The step of an option that takes a value: the one it carries itself, else the next word.
 */
const valueStep = (name: string, carried: Option.Option<string>, rest: readonly string[]): OptionStep => {
  return {
    options: [
      {
        name,
        value: Option.orElse(carried, () => {
          return Array.head(rest);
        }),
      },
    ],
    rest: Option.isSome(carried) ? rest : Array.drop(rest, 1),
  };
};

/**
 * The option of a long word, with its value after `=` or in the next word when it takes one.
 */
const readLongOption = (word: string, rest: readonly string[], grammar: ArgumentGrammar): OptionStep => {
  const name = pipe(word, String.split('='), Array.headNonEmpty);

  if (!Array.contains(grammar.valueOptions, name)) {
    return flagStep(word, rest);
  }

  return valueStep(name, name === word ? Option.none() : Option.some(pipe(word, String.slice(name.length + 1))), rest);
};

/**
 * The value a short option carries in its own word, which the letters after it are when the grammar lets them attach.
 */
const carriedValue = (letters: string, grammar: ArgumentGrammar) => {
  return pipe(letters, Option.liftPredicate(String.isNonEmpty), Option.filter(Function.constant(grammar.attached)));
};

/**
 * The flag of a letter.
 */
const letterFlag = (letter: string): ParsedOption => {
  return {
    name: `-${letter}`,
    value: Option.none(),
  };
};

/**
 * The options of a word of short options: one flag per letter up to the first letter that takes a value, which takes the
 * letters after it or the next word.
 */
const readCluster = (word: string, rest: readonly string[], grammar: ArgumentGrammar): OptionStep => {
  const letters = pipe(word, String.slice(1), String.split(''));

  const valued = Array.findFirstIndex(letters, (letter) => {
    return Array.contains(grammar.valueOptions, `-${letter}`);
  });

  return Option.match(valued, {
    onNone: () => {
      return {
        options: Array.map(letters, letterFlag),
        rest,
      };
    },
    onSome: (index) => {
      const value = valueStep(`-${letters[index]}`, carriedValue(Array.join(Array.drop(letters, index + 1), ''), grammar), rest);

      return {
        options: [...Array.map(Array.take(letters, index), letterFlag), ...value.options],
        rest: value.rest,
      };
    },
  });
};

/**
 * The option of a word that starts with one `-`: a value option alone takes the next word; a word that starts with one
 * (`-XPATCH`) holds its value when the grammar lets it attach; a cluster is read letter by letter.
 */
const readShortOption = (word: string, rest: readonly string[], grammar: ArgumentGrammar): OptionStep => {
  const head = pipe(word, String.slice(0, 2));

  if (Array.contains(grammar.valueOptions, word)) {
    return valueStep(word, Option.none(), rest);
  }

  if (grammar.clusters && word.length > 2) {
    return readCluster(word, rest, grammar);
  }

  if (grammar.attached && word.length > 2 && Array.contains(grammar.valueOptions, head)) {
    return valueStep(head, carriedValue(pipe(word, String.slice(2)), grammar), rest);
  }

  return flagStep(word, rest);
};

/**
 * The option an option word gives, with the words after it.
 */
const readOption = (word: string, rest: readonly string[], grammar: ArgumentGrammar): OptionStep => {
  if (pipe(word, String.startsWith('--'))) {
    return readLongOption(word, rest, grammar);
  }

  return readShortOption(word, rest, grammar);
};

/**
 * Reads the words one by one into what is read so far.
 */
const readWords = (words: readonly string[], grammar: ArgumentGrammar, read: ParsedArguments): ParsedArguments => {
  return Array.matchLeft(words, {
    onEmpty: Function.constant(read),
    onNonEmpty: (word, rest) => {
      if (word === END_OF_OPTIONS) {
        return {
          ...read,
          operands: [...read.operands, ...rest],
        };
      }

      if (!grammar.isOption(word) && grammar.stopsAtOperand) {
        return {
          ...read,
          operands: [...read.operands, ...words],
        };
      }

      if (!grammar.isOption(word)) {
        return readWords(rest, grammar, {
          ...read,
          operands: [...read.operands, word],
        });
      }

      const step = readOption(word, rest, grammar);

      return readWords(step.rest, grammar, {
        ...read,
        options: [...read.options, ...step.options],
      });
    },
  });
};

/**
 * Reads an argument list under a grammar: the options with their values, and the operands. An option that takes a value
 * consumes the next word, or the `=` or attached form; a `--` ends the options; an option the grammar does not know is
 * an option without a value.
 */
export const readArguments = (words: readonly string[], grammar: ArgumentGrammar): ParsedArguments => {
  return readWords(words, grammar, {
    operands: [],
    options: [],
  });
};

/**
 * The options among some that are one of the given names, in the order written.
 */
export const optionsNamed = (options: readonly ParsedOption[], names: readonly string[]) => {
  return Array.filter(options, (option) => {
    return Array.contains(names, option.name);
  });
};
