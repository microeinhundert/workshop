import { Array, Option, pipe, String } from 'effect';

import { fileLines, matchingLines, wordPattern } from '#src/features/structure/lib/name-lines.ts';
import type { ConsumptionPoint } from '#src/features/structure/model/name-lists.ts';
import { isInProject, projectFolder } from '#src/features/structure/model/project-folder.ts';
import { type Violation, violation } from '#src/features/structure/model/violation.ts';
import type { TrackedFile } from '#src/shared/model/tracked-file.ts';

/**
 * What the mention check reads: the tracked text files, the projects and the consumption points that may name them.
 */
export interface MentionScope {
  readonly consumptionPoints: readonly ConsumptionPoint[];
  readonly files: readonly TrackedFile[];
  readonly projects: readonly string[];
}

/**
 * Whether a consumption point covers a file: the file itself, or, for a point whose path ends in a slash, every file
 * below that folder.
 */
const covers = (point: ConsumptionPoint, file: string): boolean => {
  if (point.file === file) {
    return true;
  }

  return pipe(point.file, String.endsWith('/')) && pipe(file, String.startsWith(point.file));
};

/**
 * Whether a file is a consumption point of a project, and so may name it.
 */
const consumes = (points: readonly ConsumptionPoint[], file: string, project: string): boolean => {
  return Array.some(points, (point) => {
    return covers(point, file) && Array.contains(point.projects, project);
  });
};

/**
 * The mention of one project in one file, unless the file lies in the project's folder, is a consumption point of it,
 * or does not name it.
 */
const mentionIn = (scope: MentionScope, file: TrackedFile, project: string): Option.Option<Violation> => {
  if (isInProject(file.path, project) || consumes(scope.consumptionPoints, file.path, project)) {
    return Option.none();
  }

  const pattern = wordPattern(project);

  const lines = matchingLines(file.text, (line) => {
    return pattern.test(line);
  });

  return pipe(
    Option.liftPredicate(lines, Array.isReadonlyArrayNonEmpty),
    Option.map((found) => {
      return violation(
        'mention',
        `${file.path} names ${project}`,
        `${fileLines(file.path, found)} names the project "${project}" outside ${projectFolder(project)}: project-specific text belongs in ${projectFolder(project)}, and a file that consumes the project (a dependency entry, an import, a command, the project's own workflow) is listed with its reason in the consumption points of @microeinhundert/workspace-checks (data/name-lists.json)`,
      );
    }),
  );
};

/**
 * Where a project's name appears outside its folder: one violation per file and project, naming the lines.
 */
export const mentionViolations = (scope: MentionScope): readonly Violation[] => {
  return Array.flatMap(scope.files, (file) => {
    return pipe(
      scope.projects,
      Array.map((project) => {
        return mentionIn(scope, file, project);
      }),
      Array.getSomes,
    );
  });
};
