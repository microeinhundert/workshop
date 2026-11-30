import { Array, Option, pipe, String } from 'effect';

/**
 * The options of `gh pr review` that take the next word as their value, which is text, never an option.
 */
const VALUE_OPTIONS = ['-F', '-R', '-b', '--body', '--body-file', '--repo'];

/**
 * The short options of `gh pr review` that take a value, which ends a short option cluster.
 */
const VALUE_LETTERS = ['F', 'R', 'b'];

/**
 * Whether a short option cluster (`-ab`) holds `-a` before any option that takes the rest as its value.
 */
const clusterApproves = (word: string) => {
  const letters = pipe(word, String.slice(1), String.split(''));

  const flags = Array.takeWhile(letters, (letter) => {
    return !Array.contains(VALUE_LETTERS, letter);
  });

  return Array.contains(flags, 'a');
};

/**
 * Whether one option word of `gh pr review` approves: `--approve`, `--approve=…`, `-a` or a cluster holding it.
 */
const approvingWord = (word: string) => {
  if (pipe(word, String.startsWith('--'))) {
    return word === '--approve' || pipe(word, String.startsWith('--approve='));
  }

  return pipe(word, String.startsWith('-')) && clusterApproves(word);
};

/**
 * Whether an option word takes the next word as its value: a text option, or a short cluster that ends in one.
 */
const takesValue = (word: string) => {
  if (Array.contains(VALUE_OPTIONS, word)) {
    return true;
  }

  const cluster = pipe(word, String.startsWith('-')) && !pipe(word, String.startsWith('--'));

  if (!cluster) {
    return false;
  }

  return Option.exists(String.at(word, -1), (last) => {
    return Array.contains(VALUE_LETTERS, last);
  });
};

/**
 * Whether the words of a `gh pr review` approve, skipping the values of its text options (a body that mentions
 * `--approve` does not approve), whose value a cluster ending in one also takes from the next word.
 */
export const reviewApproves = (words: readonly string[]): boolean => {
  if (!Array.isReadonlyArrayNonEmpty(words)) {
    return false;
  }

  const word = Array.headNonEmpty(words);
  const rest = Array.tailNonEmpty(words);

  if (approvingWord(word)) {
    return true;
  }

  return reviewApproves(takesValue(word) ? Array.drop(rest, 1) : rest);
};
