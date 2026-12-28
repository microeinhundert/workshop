import { Array, Function, Option, pipe, Predicate, String, Struct } from 'effect';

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
   * The short options whose value only their own word carries, never the next word, such as the suffix of `sed -i.bak`:
   * a pattern of one with its value, from its letter on, as a cluster may go on with it.
   */
  readonly ownValue: Option.Option<RegExp>;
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
 * What an option word gives: the options it holds, and how many words it takes, two with the next as its value.
 */
interface OptionStep {
  readonly options: readonly ParsedOption[];
  readonly taken: number;
}

/**
 * The forms of a grammar that `argumentGrammar` turns on, each off when absent.
 */
interface GrammarForm extends Partial<Pick<ArgumentGrammar, 'attached' | 'clusters' | 'stopsAtOperand'>> {
  /**
   * The pattern of {@link ArgumentGrammar.ownValue}, read in clusters only.
   */
  readonly ownValue?: RegExp;
}

/**
 * The grammar of a program whose options start with `-`, with the given options taking a value; its forms are the ones
 * `form` turns on, and none by default: a value in the next word (or after `=` for a long option), no clusters, options
 * and operands in any order.
 */
export const argumentGrammar = (valueOptions: readonly string[], form: GrammarForm = {}): ArgumentGrammar => {
  return {
    attached: form.attached ?? false,
    clusters: form.clusters ?? false,
    isOption: pipe(String.startsWith('-'), Predicate.and(String.isNonEmpty)),
    ownValue: Option.fromUndefinedOr(form.ownValue),
    stopsAtOperand: form.stopsAtOperand ?? false,
    valueOptions,
  };
};

/**
 * The step of a flag: an option without a value.
 */
const flagStep = (name: string): OptionStep => {
  return {
    options: [
      {
        name,
        value: Option.none(),
      },
    ],
    taken: 1,
  };
};

/**
 * The step of an option that takes a value: the one it carries itself, else the next word.
 */
const valueStep = (name: string, carried: Option.Option<string>, next: Option.Option<string>): OptionStep => {
  return {
    options: [
      {
        name,
        value: Option.orElse(carried, Function.constant(next)),
      },
    ],
    taken: Option.isSome(carried) ? 1 : 2,
  };
};

/**
 * The option of a long word, with its value after `=` or in the next word when it takes one.
 */
const readLongOption = (word: string, next: Option.Option<string>, grammar: ArgumentGrammar): OptionStep => {
  const name = pipe(word, String.split('='), Array.headNonEmpty);

  if (!Array.contains(grammar.valueOptions, name)) {
    return flagStep(word);
  }

  return valueStep(name, name === word ? Option.none() : Option.some(pipe(word, String.slice(name.length + 1))), next);
};

/**
 * The value a short option carries in its own word, which the letters after it are when the grammar lets them attach.
 */
const carriedValue = (letters: string, grammar: ArgumentGrammar) => {
  return pipe(letters, Option.liftPredicate(String.isNonEmpty), Option.filter(Function.constant(grammar.attached)));
};

/**
 * The letters of a cluster that an option and the value its own word carries take ({@link ArgumentGrammar.ownValue});
 * none where the cluster does not go on with one.
 */
const ownLetters = (letters: string, grammar: ArgumentGrammar) => {
  return pipe(
    grammar.ownValue,
    Option.flatMap((pattern) => {
      return pipe(letters, String.match(pattern));
    }),
    Option.flatMap(Array.head),
    Option.filter(String.isNonEmpty),
  );
};

/**
 * The step of an option written with the value its own word carries, or alone.
 */
const ownStep = (name: string, value: string): OptionStep => {
  return {
    options: [
      {
        name,
        value: Option.liftPredicate(value, String.isNonEmpty),
      },
    ],
    taken: 1,
  };
};

/**
 * The option a cluster of short options goes on with, and the letters after it: one that takes a value takes every
 * letter that is left, or the next word.
 */
const readLetter = (letters: string, next: Option.Option<string>, grammar: ArgumentGrammar): readonly [OptionStep, string] => {
  const name = `-${pipe(letters, String.slice(0, 1))}`;
  const own = ownLetters(letters, grammar);

  if (Option.isSome(own)) {
    return [ownStep(name, pipe(own.value, String.slice(1))), pipe(letters, String.slice(own.value.length))];
  }

  const rest = pipe(letters, String.slice(1));

  if (Array.contains(grammar.valueOptions, name)) {
    return [valueStep(name, carriedValue(rest, grammar), next), ''];
  }

  return [flagStep(name), rest];
};

/**
 * The options of a word of short options, read letter by letter ({@link readLetter}).
 */
const readCluster = (word: string, next: Option.Option<string>, grammar: ArgumentGrammar): OptionStep => {
  const steps = Array.unfold(pipe(word, String.slice(1)), (letters) => {
    return pipe(
      letters,
      Option.liftPredicate(String.isNonEmpty),
      Option.map((left) => {
        return readLetter(left, next, grammar);
      }),
    );
  });

  return {
    options: Array.flatMap(steps, Struct.get('options')),
    taken: Option.match(Array.last(steps), {
      onNone: Function.constant(1),
      onSome: Struct.get('taken'),
    }),
  };
};

/**
 * The option of a word that starts with one `-`: a value option alone takes the next word; a word that starts with one
 * (`-XPATCH`) holds its value when the grammar lets it attach; a cluster is read letter by letter.
 */
const readShortOption = (word: string, next: Option.Option<string>, grammar: ArgumentGrammar): OptionStep => {
  const head = pipe(word, String.slice(0, 2));

  if (Array.contains(grammar.valueOptions, word)) {
    return valueStep(word, Option.none(), next);
  }

  if (grammar.clusters && word.length > 2) {
    return readCluster(word, next, grammar);
  }

  if (grammar.attached && word.length > 2 && Array.contains(grammar.valueOptions, head)) {
    return valueStep(head, carriedValue(pipe(word, String.slice(2)), grammar), next);
  }

  return flagStep(word);
};

/**
 * The option an option word gives, with the word after it as its value where it takes one.
 */
const readOption = (word: string, next: Option.Option<string>, grammar: ArgumentGrammar): OptionStep => {
  if (pipe(word, String.startsWith('--'))) {
    return readLongOption(word, next, grammar);
  }

  return readShortOption(word, next, grammar);
};

/**
 * The step of a word that ends the options: the given words, which are the last of the list, are all operands.
 */
const restStep = (operands: readonly string[]): OptionStep & ParsedArguments => {
  return {
    operands,
    options: [],
    taken: Number.POSITIVE_INFINITY,
  };
};

/**
 * What the word at an index of an argument list gives, with how many words it takes.
 */
const readWord = (words: readonly string[], index: number, grammar: ArgumentGrammar) => {
  return Option.map(Array.get(words, index), (word): OptionStep & ParsedArguments => {
    if (word === END_OF_OPTIONS) {
      return restStep(Array.drop(words, index + 1));
    }

    if (grammar.isOption(word)) {
      return {
        ...readOption(word, Array.get(words, index + 1), grammar),
        operands: [],
      };
    }

    if (grammar.stopsAtOperand) {
      return restStep(Array.drop(words, index));
    }

    return {
      operands: [word],
      options: [],
      taken: 1,
    };
  });
};

/**
 * Reads an argument list under a grammar: the options with their values, and the operands. An option that takes a value
 * consumes the next word, or the `=` or attached form; a `--` ends the options; an option the grammar does not know is
 * an option without a value. The words are read one after another by their index, however many they are.
 */
export const readArguments = (words: readonly string[], grammar: ArgumentGrammar): ParsedArguments => {
  const steps = Array.unfold(0, (index) => {
    return Option.map(readWord(words, index, grammar), (step): readonly [ParsedArguments, number] => {
      return [step, index + step.taken];
    });
  });

  return {
    operands: Array.flatMap(steps, Struct.get('operands')),
    options: Array.flatMap(steps, Struct.get('options')),
  };
};

/**
 * The options among some that are one of the given names, in the order written.
 */
export const optionsNamed = (options: readonly ParsedOption[], names: readonly string[]) => {
  return Array.filter(options, (option) => {
    return Array.contains(names, option.name);
  });
};
