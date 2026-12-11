import { Array, Option, pipe, String } from 'effect';

import type { Finding } from '#src/features/check/model/check.ts';
import type { Layout } from '#src/features/config/model/repository-description.ts';
import { fileLines, matchingLines, wordPattern } from '#src/features/structure/lib/name-lines.ts';
import type { ConsumptionPoint } from '#src/features/structure/model/name-lists.ts';
import { isInProject, projectFolder } from '#src/features/structure/model/project-folder.ts';
import type { TrackedFile } from '#src/shared/model/tracked-file.ts';

/**
 * What the mention check reads: the tracked text files, the projects, the layout their folders come from, the
 * consumption points that may name them and the configuration file that lists those.
 */
export interface MentionScope {
  readonly configFile: string;
  readonly consumptionPoints: readonly ConsumptionPoint[];
  readonly files: readonly TrackedFile[];
  readonly layout: Layout;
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
const mentionIn = (scope: MentionScope, file: TrackedFile, project: string): Option.Option<Finding> => {
  if (isInProject(scope.layout, file.path, project) || consumes(scope.consumptionPoints, file.path, project)) {
    return Option.none();
  }

  const pattern = wordPattern(project);

  const lines = matchingLines(file.text, (line) => {
    return pattern.test(line);
  });

  const folder = projectFolder(scope.layout, project);

  return pipe(
    Option.liftPredicate(lines, Array.isReadonlyArrayNonEmpty),
    Option.map((found): Finding => {
      return {
        fix: `Move the project-specific text into ${folder}, or, where the file consumes the project (a dependency entry, an import, a command, the project's own workflow), list it with its reason in names.consumptionPoints of ${scope.configFile}.`,
        message: `${fileLines(file.path, found)} names the project "${project}" outside ${folder}.`,
        subject: `${file.path} names ${project}`,
      };
    }),
  );
};

/**
 * Where a project's name appears outside its folder: one finding per file and project, naming the lines.
 */
export const mentionViolations = (scope: MentionScope): readonly Finding[] => {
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
