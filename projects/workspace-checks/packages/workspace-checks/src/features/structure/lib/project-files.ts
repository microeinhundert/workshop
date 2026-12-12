import { Array, Function, Option, pipe, Predicate, RegExp, String } from 'effect';

import type { Finding } from '#src/features/check/model/check.ts';
import type { Layout, ProjectFiles } from '#src/features/config/model/repository-description.ts';
import { segmentsFrom } from '#src/features/structure/lib/markdown-links.ts';
import { projectFolder } from '#src/features/structure/model/project-folder.ts';

/**
 * Why a file the check looks for counts as missing although it is on disk.
 */
const UNTRACKED_MESSAGE = 'exists but is not tracked by git';

/**
 * How to make a file on disk count.
 */
const UNTRACKED_FIX = 'Add it with `git add`, since a file git does not track is left out of every commit.';

/**
 * What the project-files check reads: the layout, the projects, the files every project holds, every tracked path,
 * every path on disk that git neither tracks nor ignores, and the text of the glossary map, if there is one.
 */
export interface ProjectFilesScope {
  readonly glossaryMap: Option.Option<string>;
  readonly layout: Layout;
  readonly paths: readonly string[];
  readonly projectFiles: ProjectFiles;
  readonly projects: readonly string[];
  readonly untracked: readonly string[];
}

/**
 * A Markdown link target whose last segment is the glossary's file name.
 */
const glossaryLink = (file: string): globalThis.RegExp => {
  return new globalThis.RegExp(`\\]\\((?<target>(?:[^)\\s]*/)?${RegExp.escape(file)})\\)`, 'gu');
};

/**
 * The glossaries a map at a path links to, relative to the repository root.
 */
export const mapTargets = (map: string, text: string, glossaryFile: string): readonly string[] => {
  const folder = pipe(map, String.split('/'), Array.dropRight(1));

  return Array.flatMap([...pipe(text, String.matchAll(glossaryLink(glossaryFile)))], (match) => {
    return pipe(
      Option.fromNullishOr(match.groups?.target),
      Option.flatMap((target) => {
        return segmentsFrom(folder, target);
      }),
      Option.map(Array.join('/')),
      Option.toArray,
    );
  });
};

/**
 * A file the check looks for: its path, the subject of its finding, and the finding's message and fix when it is
 * missing and its message when it is only untracked.
 */
interface SoughtFile {
  readonly file: string;
  readonly missing: Omit<Finding, 'subject'>;
  readonly subject: string;
  readonly untrackedMessage: string;
}

/**
 * The finding of a file the check looks for that is not tracked: untracked when it is on disk, missing otherwise.
 */
const absentFile = (scope: ProjectFilesScope, sought: SoughtFile): readonly Finding[] => {
  if (Array.contains(scope.paths, sought.file)) {
    return [];
  }

  if (Array.contains(scope.untracked, sought.file)) {
    return [
      {
        fix: UNTRACKED_FIX,
        message: sought.untrackedMessage,
        subject: sought.subject,
      },
    ];
  }

  return [
    {
      ...sought.missing,
      subject: sought.subject,
    },
  ];
};

/**
 * The files a project lacks of those every project holds.
 */
const missingFiles = (scope: ProjectFilesScope, project: string): readonly Finding[] => {
  const required = Array.join(scope.projectFiles.required, ' and ');

  return Array.flatMap(scope.projectFiles.required, (name) => {
    const file = String.concat(projectFolder(scope.layout, project), name);

    return absentFile(scope, {
      file,
      missing: {
        fix: `Add ${file}: every project holds ${required}.`,
        message: `${file} is missing.`,
      },
      subject: file,
      untrackedMessage: `${file} ${UNTRACKED_MESSAGE}.`,
    });
  });
};

/**
 * The glossary of a project and the map, when the configuration keeps glossaries.
 */
type Glossary = NonNullable<ProjectFiles['glossary']>;

/**
 * The glossaries the map of a scope links to; none when there is no map.
 */
const scopeTargets = (scope: ProjectFilesScope, glossary: Glossary): readonly string[] => {
  return Option.match(scope.glossaryMap, {
    onNone: Array.empty<string>,
    onSome: (text) => {
      return mapTargets(glossary.map, text, glossary.file);
    },
  });
};

/**
 * A project's glossary that the map does not list.
 */
const unmappedGlossary = (scope: ProjectFilesScope, glossary: Glossary, project: string): readonly Finding[] => {
  const file = String.concat(projectFolder(scope.layout, project), glossary.file);

  if (!Array.contains(scope.paths, file) || Array.contains(scopeTargets(scope, glossary), file)) {
    return [];
  }

  return [
    {
      fix: `Link it from ${glossary.map}, the one index of the projects' glossaries.`,
      message: `${file} is not listed in ${glossary.map}.`,
      subject: `${glossary.map} lacks ${file}`,
    },
  ];
};

/**
 * The map's links to glossaries that do not exist.
 */
const deadMapLinks = (scope: ProjectFilesScope, glossary: Glossary): readonly Finding[] => {
  return Array.flatMap(scopeTargets(scope, glossary), (target) => {
    return absentFile(scope, {
      file: target,
      missing: {
        fix: 'Point the entry at an existing glossary, or remove it.',
        message: `${glossary.map} links to ${target}, which does not exist.`,
      },
      subject: `${glossary.map} links ${target}`,
      untrackedMessage: `${glossary.map} links to ${target}, which ${UNTRACKED_MESSAGE}.`,
    });
  });
};

/**
 * Each project's own files: one finding per missing required file, and, where the configuration keeps glossaries, per
 * glossary the map does not list and per map entry that points at no glossary. A layout without projects has none.
 */
export const projectFileViolations = (scope: ProjectFilesScope): readonly Finding[] => {
  if (Predicate.isUndefined(scope.layout.projects)) {
    return [];
  }

  const glossary = Option.fromUndefinedOr(scope.projectFiles.glossary);

  const perProject = Array.flatMap(scope.projects, (project) => {
    const glossaryFindings = Option.match(glossary, {
      onNone: Function.constant([]),
      onSome: (found) => {
        return unmappedGlossary(scope, found, project);
      },
    });

    return [...missingFiles(scope, project), ...glossaryFindings];
  });

  const mapFindings = Option.match(glossary, {
    onNone: Function.constant([]),
    onSome: (found) => {
      return deadMapLinks(scope, found);
    },
  });

  return [...perProject, ...mapFindings];
};
