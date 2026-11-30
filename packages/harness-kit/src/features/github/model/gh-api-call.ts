import { Array, Function, Option, pipe, String } from 'effect';

/**
 * A `gh api` command line as its words read: the endpoint (`graphql` or a REST path), the method it was given, the
 * values of its fields (`-f`, `-F`, `--raw-field`, `--field`, as `name=value`) and whether it sends a body from a file
 * (`--input`).
 */
export interface GhApiCall {
  readonly endpoint: Option.Option<string>;
  readonly fields: readonly string[];
  readonly input: boolean;
  readonly method: Option.Option<string>;
}

/**
 * One option of a command line: its name, its value (`''` for a flag, or when the line ends before it) and the words
 * after it.
 */
interface OptionStep {
  readonly name: string;
  readonly rest: readonly string[];
  readonly value: string;
}

/**
 * The short options of `gh api` that take a value, which may follow in the same word (`-XPATCH`, `-fbody=x`).
 */
const SHORT_VALUE_OPTIONS = ['-F', '-H', '-X', '-f', '-p', '-q', '-t'];

/**
 * The long options of `gh api` that take a value, in the next word or after `=`.
 */
const LONG_VALUE_OPTIONS = ['--cache', '--field', '--header', '--hostname', '--input', '--jq', '--method', '--preview', '--raw-field', '--template'];

/**
 * The options that give a field.
 */
const FIELD_OPTIONS = ['-F', '-f', '--field', '--raw-field'];

/**
 * The options that give the method.
 */
const METHOD_OPTIONS = ['-X', '--method'];

/**
 * The length of a short option's name, such as `-X`.
 */
const SHORT_NAME_LENGTH = 2;

/**
 * The name of a long option word and the value it carries after `=`, if any: `--method=PUT` is `--method` and `PUT`.
 */
const splitLongOption = (word: string) => {
  return pipe(
    word,
    String.indexOf('='),
    Option.match({
      onNone: () => {
        return {
          attached: Option.none<string>(),
          name: word,
        };
      },
      onSome: (separator) => {
        return {
          attached: Option.some(pipe(word, String.slice(separator + 1))),
          name: pipe(word, String.slice(0, separator)),
        };
      },
    }),
  );
};

/**
 * The option of a short cluster that takes a value, with the value it carries itself: `-iX PUT` is `-X` with none,
 * `-iXPUT` is `-X` and `PUT`; none when no option of the cluster takes one.
 */
const clusterValueOption = (word: string) => {
  const letters = pipe(word, String.slice(1));

  return Option.map(
    Array.findFirstIndex(String.split(letters, ''), (letter) => {
      return Array.contains(SHORT_VALUE_OPTIONS, `-${letter}`);
    }),
    (index) => {
      const rest = pipe(letters, String.slice(index + 1));

      return {
        attached: String.isEmpty(rest) ? Option.none<string>() : Option.some(rest),
        name: `-${pipe(letters, String.slice(index, index + 1))}`,
      };
    },
  );
};

/**
 * The name of an option word and the value it carries itself, if any: `--method=PUT` is `--method` and `PUT`, `-XPATCH`
 * is `-X` and `PATCH`, and a cluster of flags ending in one that takes a value (`-iX`) is that one.
 */
const splitOption = (word: string) => {
  if (pipe(word, String.startsWith('--'))) {
    return splitLongOption(word);
  }

  const name = pipe(word, String.slice(0, SHORT_NAME_LENGTH));

  if (word.length > SHORT_NAME_LENGTH && !Array.contains(SHORT_VALUE_OPTIONS, name)) {
    return Option.getOrElse(clusterValueOption(word), () => {
      return {
        attached: Option.none<string>(),
        name: word,
      };
    });
  }

  if (word.length > SHORT_NAME_LENGTH && Array.contains(SHORT_VALUE_OPTIONS, name)) {
    return {
      attached: Option.some(pipe(word, String.slice(SHORT_NAME_LENGTH))),
      name,
    };
  }

  return {
    attached: Option.none<string>(),
    name: word,
  };
};

/**
 * Reads the option word and, when the option takes its value from the next word, that word too.
 */
const readOption = (word: string, rest: readonly string[]): OptionStep => {
  const { attached, name } = splitOption(word);
  const takesValue = Array.contains(SHORT_VALUE_OPTIONS, name) || Array.contains(LONG_VALUE_OPTIONS, name);

  if (!takesValue || Option.isSome(attached)) {
    return {
      name,
      rest,
      value: Option.getOrElse(attached, Function.constant('')),
    };
  }

  return {
    name,
    rest: Array.drop(rest, 1),
    value: Option.getOrElse(Array.head(rest), Function.constant('')),
  };
};

/**
 * The call with the given option noted: a field, the method or the input.
 */
const withOption = (call: GhApiCall, option: OptionStep): GhApiCall => {
  if (Array.contains(FIELD_OPTIONS, option.name)) {
    return {
      ...call,
      fields: Array.append(call.fields, option.value),
    };
  }

  if (Array.contains(METHOD_OPTIONS, option.name)) {
    return {
      ...call,
      method: Option.some(option.value),
    };
  }

  return {
    ...call,
    input: call.input || option.name === '--input',
  };
};

/**
 * The call with the given plain word noted: the first one is the endpoint.
 */
const withWord = (call: GhApiCall, word: string): GhApiCall => {
  return {
    ...call,
    endpoint: Option.orElseSome(call.endpoint, Function.constant(word)),
  };
};

/**
 * Reads the words of a `gh api` command line after `api` into the call noted so far.
 */
const readApiWords = (call: GhApiCall, words: readonly string[]): GhApiCall => {
  if (!Array.isReadonlyArrayNonEmpty(words)) {
    return call;
  }

  const word = Array.headNonEmpty(words);
  const rest = Array.tailNonEmpty(words);

  if (pipe(word, String.startsWith('-'))) {
    const option = readOption(word, rest);

    return readApiWords(withOption(call, option), option.rest);
  }

  return readApiWords(withWord(call, word), rest);
};

/**
 * The path a call's endpoint names, as the kind of the call is read from: without a leading or trailing `/` and
 * without its query, so `/graphql` is `graphql` and `repos/o/r/pulls/1/merge/?x=1` ends in `/merge`.
 */
export const endpointPath = (call: GhApiCall) => {
  return pipe(Option.getOrElse(call.endpoint, Function.constant('')), String.replace(/\?.*$/u, ''), String.replace(/^\/+|\/+$/gu, ''));
};

/**
 * Reads the words of a `gh api` command line after `api`.
 */
export const readGhApiCall = (words: readonly string[]): GhApiCall => {
  return readApiWords(
    {
      endpoint: Option.none(),
      fields: [],
      input: false,
      method: Option.none(),
    },
    words,
  );
};
