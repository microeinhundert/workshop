import { Array, Option, pipe, String } from 'effect';

import { fileLines, matchingLines, tokenPattern, wordPattern } from '#src/features/structure/lib/name-lines.ts';
import type { NameLists, RetiredName } from '#src/features/structure/model/name-lists.ts';
import { type Violation, violation } from '#src/features/structure/model/violation.ts';
import type { TrackedFile } from '#src/shared/model/tracked-file.ts';

/**
 * One retired name in one file, unless the file lies in a folder where the name still names something real.
 */
const retiredIn = (file: TrackedFile, retired: RetiredName): Option.Option<Violation> => {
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

  return Option.some(violation('retired-name', `${file.path} holds ${retired.name}`, `${fileLines(file.path, lines)} holds the retired name "${retired.name}": use the name that replaced it`));
};

/**
 * The repository's name in one file, unless the file is one of its listed places.
 */
const repositoryNameIn = (file: TrackedFile, repository: NameLists['repository']): Option.Option<Violation> => {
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

  return Option.some(
    violation(
      'repository-name',
      file.path,
      `${fileLines(file.path, lines)} names the repository "${repository.name}" outside its listed places: say "the repository", or list the file with its reason in the repository's places of @microeinhundert/workspace-checks (data/name-lists.json), so a rename stays a small change`,
    ),
  );
};

/**
 * The retired names left in the tracked files and the repository's name outside its listed places: one violation per
 * file and retired name, and one per file that names the repository.
 */
export const nameViolations = (files: readonly TrackedFile[], lists: NameLists): readonly Violation[] => {
  return Array.flatMap(files, (file) => {
    const retired = Array.map(lists.retired, (name) => {
      return retiredIn(file, name);
    });

    return Array.getSomes([...retired, repositoryNameIn(file, lists.repository)]);
  });
};
