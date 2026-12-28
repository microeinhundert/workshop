import { Array, Option, pipe, String } from 'effect';

import { resolvedPath } from '#src/shared/model/resolved-path.ts';
import type { ScreenedCommand } from '#src/shared/model/screened-commands.ts';

/**
 * What the shell expands to the names of files in a word (`src/*.ts`, `src/{a,b}.ts`), which the parser keeps as text;
 * a quoted one, which names itself, is taken for one too, since the words come without their quotes.
 */
const FILE_PATTERN = /[*?[{]/u;

/**
 * What ends an argument the line does not tell: a character no word of a shell can hold.
 */
const UNTOLD = '\0';

/**
 * Whether a value stands for the one argument its word is: a variable that holds blanks may be several, since the shell
 * splits it (`FILES='a.ts b.ts'; sed -i … $FILES`). A quoted one, which it does not split, is taken for several too,
 * since the words come without their quotes.
 */
const isOneArgument = (word: string, value: string) => {
  return value === word || !/\s/u.test(value);
};

/**
 * The arguments of a command by their values, as the grammar of its program reads them. One whose value the parser does
 * not know (`"$(mktemp)"`), or that may be several ({@link isOneArgument}), stays as the line writes it, marked for
 * {@link toldPath}, so an option before the unknown part (`--in-place=$SUFFIX`) still reads as one.
 */
export const toldArguments = ({ values, words }: ScreenedCommand): readonly string[] => {
  const told = Array.zipWith(words, values, (word, value) => {
    return pipe(
      value,
      Option.filter((known) => {
        return isOneArgument(word, known);
      }),
      Option.getOrElse(() => {
        return String.concat(word, UNTOLD);
      }),
    );
  });

  return Array.drop(told, 1);
};

/**
 * The absolute path an argument of {@link toldArguments} names for a command that runs in the given folder; none where
 * the line does not tell it, the shell expands it ({@link FILE_PATTERN}), or it is relative and the folder is not
 * known.
 */
export const toldPath = (folder: Option.Option<string>, argument: string): Option.Option<string> => {
  if (FILE_PATTERN.test(argument) || pipe(argument, String.includes(UNTOLD))) {
    return Option.none();
  }

  if (pipe(argument, String.startsWith('/'))) {
    return Option.some(resolvedPath('/', argument));
  }

  return Option.map(folder, (known) => {
    return resolvedPath(known, argument);
  });
};
