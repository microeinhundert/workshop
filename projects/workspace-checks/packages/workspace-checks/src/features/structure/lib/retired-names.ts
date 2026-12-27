import { Array, Option, pipe, String } from 'effect';

import type { Finding } from '#src/features/check/model/check.ts';
import { fileLines, matchingLines, tokenPattern } from '#src/features/structure/lib/name-lines.ts';
import type { RetiredName } from '#src/features/structure/model/name-lists.ts';
import type { TextFile } from '#src/shared/model/text-file.ts';

/**
 * One retired name in one file, unless the file lies in a folder where the name still names something real.
 */
const retiredIn = (file: TextFile, retired: RetiredName): Option.Option<Finding> => {
  const allowed = Array.some(retired.allowedIn, (folder) => {
    return pipe(file.path, String.startsWith(folder));
  });

  const pattern = tokenPattern(retired.name);

  const lines = matchingLines(file.text, (line) => {
    return pattern.test(line);
  });

  if (allowed || !Array.isReadonlyArrayNonEmpty(lines)) {
    return Option.none();
  }

  return Option.some({
    fix: 'Use the name that replaced it.',
    message: `${fileLines(file.path, lines)} holds the retired name "${retired.name}".`,
    subject: `${file.path} holds ${retired.name}`,
  });
};

/**
 * The retired names left in the tracked files: one finding per file and retired name, outside the folders listed with
 * it.
 */
export const retiredNameViolations = (files: readonly TextFile[], retired: readonly RetiredName[]): readonly Finding[] => {
  return Array.flatMap(files, (file) => {
    return Array.getSomes(
      Array.map(retired, (name) => {
        return retiredIn(file, name);
      }),
    );
  });
};
