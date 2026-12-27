import { Array, Option, Predicate } from 'effect';

import type { Finding } from '#src/features/check/model/check.ts';
import type { Names } from '#src/features/config/model/repository-description.ts';
import { fileLines, matchingLines, wordPattern } from '#src/features/structure/lib/name-lines.ts';
import type { TextFile } from '#src/shared/model/text-file.ts';

/**
 * The repository's name and the files it may appear in.
 */
type RepositoryName = NonNullable<Names['repository']>;

/**
 * The repository's name in one file, unless the file is one of its listed places.
 */
const repositoryNameIn = (file: TextFile, repository: RepositoryName, configFile: string): Option.Option<Finding> => {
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
export const repositoryNameViolations = (files: readonly TextFile[], repository: RepositoryName | undefined, configFile: string): readonly Finding[] => {
  if (Predicate.isUndefined(repository)) {
    return [];
  }

  return Array.flatMap(files, (file) => {
    return Option.toArray(repositoryNameIn(file, repository, configFile));
  });
};
