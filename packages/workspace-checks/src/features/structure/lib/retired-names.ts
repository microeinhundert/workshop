import { Array, Option, pipe, Predicate, String } from 'effect';

import type { Finding } from '#src/features/check/model/check.ts';
import type { Names } from '#src/features/config/model/repository-description.ts';
import { fileLines, matchingLines, tokenPattern, wordPattern } from '#src/features/structure/lib/name-lines.ts';
import type { RetiredName } from '#src/features/structure/model/name-lists.ts';
import type { TrackedFile } from '#src/shared/model/tracked-file.ts';

/**
 * The repository's name and the files it may appear in.
 */
export type RepositoryName = NonNullable<Names['repository']>;

/**
 * One retired name in one file, unless the file lies in a folder where the name still names something real.
 */
const retiredIn = (file: TrackedFile, retired: RetiredName): Option.Option<Finding> => {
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
export const retiredNameViolations = (files: readonly TrackedFile[], retired: readonly RetiredName[]): readonly Finding[] => {
  return Array.flatMap(files, (file) => {
    return Array.getSomes(
      Array.map(retired, (name) => {
        return retiredIn(file, name);
      }),
    );
  });
};

/**
 * The repository's name in one file, unless the file is one of its listed places.
 */
const repositoryNameIn = (file: TrackedFile, repository: RepositoryName, configFile: string): Option.Option<Finding> => {
  const listed = Array.some(repository.places, (place) => {
    return place.file === file.path;
  });

  const pattern = wordPattern(repository.name);

  const lines = matchingLines(file.text, (line) => {
    return pattern.test(line);
  });

  if (listed || !Array.isReadonlyArrayNonEmpty(lines)) {
    return Option.none();
  }

  return Option.some({
    fix: `Say "the repository", or list the file with its reason in names.repository.places of ${configFile}, so a rename stays a small change.`,
    message: `${fileLines(file.path, lines)} names the repository "${repository.name}" outside its listed places.`,
    subject: file.path,
  });
};

/**
 * The repository's name outside its listed places: one finding per file that names it; none when the configuration
 * names no repository.
 */
export const repositoryNameViolations = (files: readonly TrackedFile[], repository: RepositoryName | undefined, configFile: string): readonly Finding[] => {
  if (Predicate.isUndefined(repository)) {
    return [];
  }

  return Array.flatMap(files, (file) => {
    return Option.toArray(repositoryNameIn(file, repository, configFile));
  });
};
