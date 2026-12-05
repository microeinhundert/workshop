import { Array, pipe, String } from 'effect';

/**
 * The program and arguments a command a package launcher runs is read as: a first word that ends in `.py` (`uv run x.py`)
 * is a script run as `python3`.
 */
export const launchedProgram = (words: readonly [string, ...string[]]): readonly [string, readonly string[]] => {
  if (pipe(words[0], String.endsWith('.py'))) {
    return ['python3', words];
  }

  return [words[0], Array.drop(words, 1)];
};
