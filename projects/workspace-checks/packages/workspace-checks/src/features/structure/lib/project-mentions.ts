import { Array, Option, pipe, String } from 'effect';

import type { Finding } from '#src/features/check/model/check.ts';
import type { Layout } from '#src/features/config/model/repository-description.ts';
import { fileLines, matchingLines, wordPattern } from '#src/features/structure/lib/name-lines.ts';
import type { ConsumptionPoint } from '#src/features/structure/model/name-lists.ts';
import { isInProject, projectFolder } from '#src/features/structure/model/project-folder.ts';
import type { TextFile } from '#src/shared/model/text-file.ts';

/**
 * What the mention check reads: the text files, the projects, the layout their folders come from, the
 * consumption points that may name them, the configuration file that lists those, and the paths of the files the run
 * reads itself (its configuration files and its baseline), whose names a file may cite without naming a project.
 */
interface MentionScope {
  readonly configFile: string;
  readonly consumptionPoints: readonly ConsumptionPoint[];
  readonly files: readonly TextFile[];
  readonly layout: Layout;
  readonly ownFiles: readonly string[];
  readonly projects: readonly string[];
}

/**
 * The scope of the mention check with the names of the files the run reads itself, taken from their paths once.
 */
interface NamedScope extends MentionScope {
  readonly ownFileNames: readonly string[];
}

/**
 * The file name at the end of a path relative to the root.
 */
const fileName = (file: string): string => {
  return pipe(file, String.split('/'), Array.lastNonEmpty);
};

/**
 * A line without the names of the files the run reads itself, each replaced by a line break, which separates the words
 * around it as the name did: `workspace-checks.config.ts` cites the configuration, not the project `workspace-checks`.
 */
const withoutOwnFileNames = (line: string, names: readonly string[]): string => {
  return Array.reduce(names, line, (rest: string, name) => {
    return pipe(rest, String.replaceAll(name, '\n'));
  });
};

/**
 * An absolute web URL: it points outside the repository, so it consumes no project and its path names none.
 */
const ABSOLUTE_URL = /https?:\/\/[^\s)<>\]"'`]+/gu;

/**
 * A line without its absolute web URLs, each replaced by a line break like a file name.
 */
const withoutUrls = (line: string): string => {
  return pipe(line, String.replaceAll(ABSOLUTE_URL, '\n'));
};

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
 * or does not name it but in an absolute web URL or the names of the files the run reads itself.
 */
const mentionIn = (scope: NamedScope, file: TextFile, project: string): Option.Option<Finding> => {
  if (isInProject(scope.layout, file.path, project) || consumes(scope.consumptionPoints, file.path, project)) {
    return Option.none();
  }

  const pattern = wordPattern(project);

  const lines = matchingLines(file.text, (line) => {
    return pattern.test(withoutOwnFileNames(withoutUrls(line), scope.ownFileNames));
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
 * Where a project's name appears outside its folder, but in the names of the files the run reads itself: one finding
 * per file and project, naming the lines.
 */
export const mentionViolations = (scope: MentionScope): readonly Finding[] => {
  const named: NamedScope = {
    ...scope,
    ownFileNames: pipe(scope.ownFiles, Array.map(fileName), Array.dedupe),
  };

  return Array.flatMap(scope.files, (file) => {
    return pipe(
      scope.projects,
      Array.map((project) => {
        return mentionIn(named, file, project);
      }),
      Array.getSomes,
    );
  });
};
