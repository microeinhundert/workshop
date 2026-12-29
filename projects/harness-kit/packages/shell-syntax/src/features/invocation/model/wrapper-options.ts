import { Array, Number, Option, pipe, Predicate, String } from 'effect';

/**
 * How a program's options read: what counts as an option, and the options that take the next word as their value.
 */
interface OptionGrammar {
  readonly isOption: Predicate.Predicate<string>;
  readonly valueOptions: readonly string[];
}

/**
 * The word that ends a program's options.
 */
const END_OF_OPTIONS = '--';

/**
 * Whether a word is longer than one character, so that a lone `-` (standard input) or `+` is an operand.
 */
const isLongerThanOne: Predicate.Predicate<string> = (word) => {
  return word.length > 1;
};

/**
 * The options of a prefix wrapper, which start with `-`.
 */
export const dashOptions = (valueOptions: readonly string[]): OptionGrammar => {
  return {
    isOption: pipe(String.startsWith('-'), Predicate.and(isLongerThanOne)),
    valueOptions,
  };
};

/**
 * The options of a shell, which start with `-` or `+`.
 */
export const SHELL_OPTIONS: OptionGrammar = {
  isOption: pipe(String.startsWith('-'), Predicate.or(String.startsWith('+')), Predicate.and(isLongerThanOne)),
  valueOptions: ['-o', '+o', '-O', '+O', '--rcfile', '--init-file'],
};

/**
 * How many words an option takes: two when it takes the next word as its value.
 */
const optionLength = (grammar: OptionGrammar, word: string) => {
  if (Array.contains(grammar.valueOptions, word)) {
    return 2;
  }

  return 1;
};

/**
 * A short option with others behind it in one word: `-nu`.
 */
const CLUSTER = /^-[^-]./u;

/**
 * Whether an option word is a cluster whose last option takes the next word as its value (`-nu` of `sudo -nu bob ls`),
 * which {@link optionCount} does not count: it reads a cluster as one option without a value.
 */
export const isClusterWithValue = (word: string, { valueOptions }: OptionGrammar) => {
  if (!CLUSTER.test(word)) {
    return false;
  }

  const letters = pipe(word, String.split(''), Array.drop(1));

  const firstWithValue = Array.findFirstIndex(letters, (letter) => {
    return Array.contains(valueOptions, `-${letter}`);
  });

  return Option.contains(firstWithValue, letters.length - 1);
};

/**
 * How many of a program's words after its name are options and their values; a `--` ends them and counts.
 */
export const optionCount = (words: readonly string[], grammar: OptionGrammar) => {
  const lengths = Array.unfold(0, (index) => {
    return pipe(
      Array.get(words, index),
      Option.filter((word) => {
        return word !== END_OF_OPTIONS && grammar.isOption(word);
      }),
      Option.map((word): readonly [number, number] => {
        const length = optionLength(grammar, word);

        return [length, index + length];
      }),
    );
  });

  const counted = Number.sumAll(lengths);

  if (Option.contains(Array.get(words, counted), END_OF_OPTIONS)) {
    return Number.increment(counted);
  }

  return counted;
};

/**
 * The value of the last of some options among a program's option words, such as the folder of `-C dir`.
 */
export const optionValue = (options: readonly string[], names: readonly string[]) => {
  return pipe(
    Array.findLastIndex(options, (word) => {
      return Array.contains(names, word);
    }),
    Option.flatMap((index) => {
      return Array.get(options, index + 1);
    }),
  );
};

/**
 * Whether any of a program's option words is one of some options.
 */
export const hasOption = (options: readonly string[], names: readonly string[]) => {
  return Array.some(options, (option) => {
    return Array.contains(names, option);
  });
};
