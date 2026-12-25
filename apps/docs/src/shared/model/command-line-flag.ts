import { Array, Option, pipe, Predicate, Schema, String } from 'effect';

/**
 * A flag of a command, as its help shows it; `description` is empty when the flag has none. `negation` is the form that
 * sets a boolean flag to false (`--no-<name>` unless the flag renames it), `null` when it has none, and `isOnByDefault`
 * says whether a boolean flag is on in every run whose command line leaves it out; a reference that leaves either out
 * is refused, since nothing else in it tells.
 */
export const ReferenceFlagSchema = Schema.Struct({
  aliases: Schema.String.pipe(Schema.Array),
  description: Schema.String,
  isOnByDefault: Schema.Boolean,
  name: Schema.String,
  negation: Schema.NullOr(Schema.String),
  required: Schema.Boolean,
  type: Schema.String,
});

/**
 * A flag of a command.
 */
export type ReferenceFlag = typeof ReferenceFlagSchema.Type;

/**
 * Every form a command line takes of a flag: its name, its aliases and its negated form, where the reference gives one.
 */
export const flagForms = ({ aliases, name, negation }: ReferenceFlag): readonly string[] => {
  return [`--${name}`, ...aliases, ...Array.fromNullishOr(negation)];
};

/**
 * The flag a word of a command line names, without the brackets of an optional one or the value written with `=` or, as
 * one that may be left out, `[=value]`.
 */
export const flagOf = (word: string): string => {
  return pipe(word, String.replace(/^\[/u, ''), String.replace(/\[?[=\]].*$/u, ''));
};

/**
 * The flags of a cluster of short ones, a word for each: `-qp=ci` is `-q` and `-p=ci`. Any other word stays as it is.
 */
export const clusteredFlags = (word: string): readonly string[] => {
  return pipe(word, String.replaceAll(/(?<=^\[?-[a-z]+)(?=[a-z])/giu, '\n-'), String.split('\n'));
};

/**
 * Whether a word is one `effect/cli` reads as a value: no flag, where a lone `-` and a negative number are none. A
 * placeholder stands for a value, `<name>`; a word with any other bracket, a lone quote or a sign of the shell is a
 * piece of a usage line, `[flags]`, which stands for none.
 */
const isValue = (word: string) => {
  return /^(?:"[^"]*"|'[^']*'|<[^<>]+>|[^-[\]<>"'(){}|&;][^[\]<>"'(){}|&;]*|-(?:(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)?)$/iu.test(word);
};

/**
 * Whether a word is one `effect/cli` reads as the value of a boolean flag before it; it leaves any other alone.
 */
const isBooleanLiteral = Schema.is(Schema.Literals(['true', 'yes', 'on', '1', 'y', 'false', 'no', 'off', '0', 'n']));

/**
 * Whether a flag written without `=` takes the word after it as its value: a boolean flag, which alone has a negated
 * form, only a literal, one whose value may be left out (`[=type]`) none, and any other the next value.
 */
const takesWord = ({ negation, type }: ReferenceFlag, word: string) => {
  if (pipe(type, String.startsWith('[='))) {
    return false;
  }

  if (type === 'boolean' || Predicate.isNotNull(negation)) {
    return isBooleanLiteral(word);
  }

  return isValue(word);
};

/**
 * The flags a command line may give at one place, in the order `effect/cli` takes them out of the line: the global
 * ones, those each command above shares with the ones below it, then the command's own.
 */
export type FlagRounds = readonly (readonly ReferenceFlag[])[];

/**
 * The flag of the rounds that a word names, with the rounds taken before it. Of two flags with one name the command's
 * own is meant.
 */
const flagIn = (rounds: FlagRounds, word: string) => {
  const form = flagOf(word);

  const candidates = Array.flatMap(rounds, (flags, round) => {
    return Array.map(flags, (flag) => {
      return {
        earlier: Array.take(rounds, round),
        flag,
      };
    });
  });

  return Array.findLast(candidates, ({ flag }) => {
    return Array.contains(flagForms(flag), form);
  });
};

/**
 * The words of a command line past the flags of the rounds it starts with and the words they take. The flags of an
 * earlier round are gone from the line once a flag looks for its value, so it takes the word after them:
 * `--profile --help ci` gives the profile `ci`.
 */
const pastFlags = (rounds: FlagRounds, words: readonly string[]): readonly string[] => {
  const first = Array.head(words);

  const found = Option.flatMap(first, (word) => {
    return flagIn(rounds, word);
  });

  if (Option.isNone(first) || Option.isNone(found)) {
    return words;
  }

  const { earlier, flag } = found.value;
  const next = pastFlags(earlier, Array.drop(words, 1));

  // `--name=value` holds its value, and `[--name]` ends before the next word.
  const isClosed = /[=\]]/u.test(first.value);

  const taken = Option.filter(Array.head(next), (word) => {
    return !isClosed && takesWord(flag, word);
  });

  return pastFlags(rounds, Option.isSome(taken) ? Array.drop(next, 1) : next);
};

/**
 * The words of a command line from its first value on, which alone can name a subcommand. A flag of no round takes no
 * word, and a word that is neither a flag nor a value is passed over.
 */
export const fromFirstValue = (rounds: FlagRounds, words: readonly string[]): readonly string[] => {
  const rest = pastFlags(rounds, words);

  if (Array.head(rest).pipe(Option.exists(Predicate.not(isValue)))) {
    return fromFirstValue(rounds, Array.drop(rest, 1));
  }

  return rest;
};
