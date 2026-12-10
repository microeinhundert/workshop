import { Array, Option, pipe } from 'effect';

import { takeWrapper, type Unwrapped } from '#src/features/invocation/model/unwrapped.ts';

/**
 * The package launchers whose `-c` (`--call`) runs a script given as a string, by the words that name them.
 */
const CALL_LAUNCHERS: readonly (readonly string[])[] = [['npx'], ['npm', 'exec'], ['npm', 'x'], ['pnpm', 'exec']];

/**
 * The options of those launchers that run the word after them as a script.
 */
const CALL_OPTIONS: readonly string[] = ['-c', '--call', '--shell-mode'];

/**
 * How many words the launcher at the start of the words takes; none when they start with no such launcher.
 */
const launcherLength = (words: readonly string[]) => {
  return pipe(
    CALL_LAUNCHERS,
    Array.findFirst((launcher) => {
      return Array.every(launcher, (word, index) => {
        return Option.exists(Array.get(words, index), (given) => {
          return given === word;
        });
      });
    }),
    Option.map((launcher) => {
      return launcher.length;
    }),
  );
};

/**
 * The index of the first option of the words, before a `--` that ends them, that runs the word after it as a script,
 * with that word.
 */
const callOption = (words: readonly string[]) => {
  const options = Array.takeWhile(words, (word) => {
    return word !== '--';
  });

  return pipe(
    Array.findFirstIndex(options, (word) => {
      return Array.contains(CALL_OPTIONS, word);
    }),
    Option.flatMap((index) => {
      return Option.map(Array.get(options, index + 1), (script) => {
        return {
          script,
          taken: index + 2,
        };
      });
    }),
  );
};

/**
 * A package launcher with its `-c` taken off, running the script after it (`npx -c 'python3 x.py'`); none for a command
 * that is no launcher, or one with no such option.
 */
export const takeCallString = (unwrapped: Unwrapped): Option.Option<Unwrapped> => {
  return Option.flatMap(launcherLength(unwrapped.argv), (length) => {
    return Option.map(callOption(Array.drop(unwrapped.argv, length)), ({ script, taken }) => {
      return takeWrapper(unwrapped, length + taken, {
        argv: [script],
        runs: 'script',
      });
    });
  });
};
