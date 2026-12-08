import { Array, Option, pipe, String } from 'effect';

import { projectFolder } from '#src/features/structure/model/project-folder.ts';
import { type Violation, violation } from '#src/features/structure/model/violation.ts';

/**
 * The files every project has at the top of its folder: its description and its agent instructions.
 */
const REQUIRED_FILES: readonly string[] = ['README.md', 'AGENTS.md'];

/**
 * The root document that indexes the glossaries, one per context.
 */
export const GLOSSARY_MAP = 'GLOSSARY-MAP.md';

/**
 * A project's glossary, relative to its folder.
 */
const GLOSSARY = 'GLOSSARY.md';

/**
 * A Markdown link target that names a glossary (`](projects/<project>/GLOSSARY.md)`).
 */
const GLOSSARY_LINK = /\]\((?<target>[^)\s]*GLOSSARY\.md)\)/gu;

/**
 * The `./` a relative link may start with.
 */
const CURRENT_FOLDER = /^\.\//u;

/**
 * Why a file the check looks for counts as missing although it is on disk.
 */
const UNTRACKED_REASON = 'exists but is not tracked by git: add it with `git add`, since the checks read tracked files only';

/**
 * What the project-files check reads: the projects, every tracked path, every path on disk that git neither tracks nor
 * ignores, and the text of the glossary map, if there is one.
 */
export interface ProjectFilesScope {
  readonly glossaryMap: Option.Option<string>;
  readonly paths: readonly string[];
  readonly projects: readonly string[];
  readonly untracked: readonly string[];
}

/**
 * The glossaries the map links to, relative to the repository root.
 */
export const mapTargets = (map: string): readonly string[] => {
  return Array.flatMap([...pipe(map, String.matchAll(GLOSSARY_LINK))], (match) => {
    return pipe(Option.fromNullishOr(match.groups?.target), Option.map(String.replace(CURRENT_FOLDER, '')), Option.toArray);
  });
};

/**
 * The glossaries the map of a scope links to, none when there is no map.
 */
const scopeTargets = (scope: ProjectFilesScope): readonly string[] => {
  return Option.match(scope.glossaryMap, {
    onNone: Array.empty<string>,
    onSome: mapTargets,
  });
};

/**
 * The files a project lacks of those every project has.
 */
const missingFiles = (scope: ProjectFilesScope, project: string): readonly Violation[] => {
  return Array.flatMap(REQUIRED_FILES, (name) => {
    const file = String.concat(projectFolder(project), name);

    if (Array.contains(scope.paths, file)) {
      return [];
    }

    if (Array.contains(scope.untracked, file)) {
      return [violation('project-files', file, `${file} ${UNTRACKED_REASON}`)];
    }

    return [violation('project-files', file, `${file} is missing: every project describes itself in its README.md and instructs agents in its AGENTS.md`)];
  });
};

/**
 * A project's glossary that the map does not list.
 */
const unmappedGlossary = (scope: ProjectFilesScope, project: string): readonly Violation[] => {
  const glossary = String.concat(projectFolder(project), GLOSSARY);

  if (!Array.contains(scope.paths, glossary) || Array.contains(scopeTargets(scope), glossary)) {
    return [];
  }

  return [violation('project-files', `${GLOSSARY_MAP} lacks ${glossary}`, `${glossary} is not listed in ${GLOSSARY_MAP}: the map at the repository root is the one index of the contexts and their glossaries`)];
};

/**
 * The map's links to glossaries that do not exist.
 */
const deadMapLinks = (scope: ProjectFilesScope): readonly Violation[] => {
  return Array.flatMap(scopeTargets(scope), (target) => {
    if (Array.contains(scope.paths, target)) {
      return [];
    }

    if (Array.contains(scope.untracked, target)) {
      return [violation('project-files', `${GLOSSARY_MAP} links ${target}`, `${GLOSSARY_MAP} links to ${target}, which ${UNTRACKED_REASON}`)];
    }

    return [violation('project-files', `${GLOSSARY_MAP} links ${target}`, `${GLOSSARY_MAP} links to ${target}, which does not exist: every entry of the map points at an existing glossary`)];
  });
};

/**
 * Each project's own files: one violation per missing README or agent instructions, per glossary the map does not list
 * and per map entry that points at no glossary.
 */
export const projectFileViolations = (scope: ProjectFilesScope): readonly Violation[] => {
  const perProject = Array.flatMap(scope.projects, (project) => {
    return [...missingFiles(scope, project), ...unmappedGlossary(scope, project)];
  });

  return [...perProject, ...deadMapLinks(scope)];
};
