import { packageRoot, repositoryAt } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Option, Path, pipe, Record, Schema, String } from 'effect';

import { entryModuleViolations } from '#src/features/structure/lib/entry-modules.ts';
import { brokenLinkViolations } from '#src/features/structure/lib/markdown-links.ts';
import { GLOSSARY_MAP, projectFileViolations } from '#src/features/structure/lib/project-files.ts';
import { mentionViolations } from '#src/features/structure/lib/project-mentions.ts';
import { RecordedViolationsSchema } from '#src/features/structure/lib/recorded-violations.ts';
import { nameViolations } from '#src/features/structure/lib/retired-names.ts';
import { dependencyViolations } from '#src/features/structure/lib/workspace-dependencies.ts';
import { locationViolations } from '#src/features/structure/lib/workspace-locations.ts';
import { NameListsSchema } from '#src/features/structure/model/name-lists.ts';
import { PROJECTS_FOLDER } from '#src/features/structure/model/project-folder.ts';
import { trackedFilePaths, trackedFiles, untrackedFilePaths } from '#src/shared/api/tracked-files.ts';
import { checkedWorkspace } from '#src/shared/lib/checked-workspace.ts';
import type { TrackedFile } from '#src/shared/model/tracked-file.ts';

/**
 * The folder of this package's data files, which the checks read and never check: they name the projects, the retired
 * names and the repository by design.
 */
const DATA_FOLDER = 'data';

/**
 * The data file of the names the checks know besides the projects'.
 */
const NAME_LISTS_FILE = 'name-lists.json';

/**
 * The data file of the violations the repository is known to have.
 */
export const RECORDED_VIOLATIONS_FILE = 'recorded-violations.json';

/**
 * Decodes the text of the name lists.
 */
const decodeNameLists = Schema.decodeEffect(Schema.fromJsonString(NameListsSchema));

/**
 * Decodes the text of the recorded violations.
 */
const decodeRecordedViolations = Schema.decodeEffect(Schema.fromJsonString(RecordedViolationsSchema));

/**
 * The absolute folder of this package's data files.
 */
export const dataFolder = Effect.fn('dataFolder')(function* () {
  const path = yield* Path.Path;
  const root = yield* packageRoot(import.meta.dirname);

  return path.join(root, DATA_FOLDER);
});

/**
 * The text of one of this package's data files.
 */
const dataText = Effect.fn('dataText')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* dataFolder();

  return yield* fileSystem.readFileString(path.join(folder, file));
});

/**
 * The name lists of this package.
 */
export const nameLists = Effect.fn('nameLists')(function* () {
  const text = yield* dataText(NAME_LISTS_FILE);

  return yield* decodeNameLists(text);
});

/**
 * The recorded violations of this package.
 */
export const recordedViolations = Effect.fn('recordedViolations')(function* () {
  const text = yield* dataText(RECORDED_VIOLATIONS_FILE);

  return yield* decodeRecordedViolations(text);
});

/**
 * The projects of the repository: the folders directly below `projects/`.
 */
export const projects = Effect.fn('projects')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(root, PROJECTS_FOLDER);
  const exists = yield* fileSystem.exists(folder);

  if (!exists) {
    return Array.empty<string>();
  }

  const entries = yield* fileSystem.readDirectoryEntries(folder);

  return pipe(
    entries,
    Array.flatMap(({ name, type }) => {
      if (type !== 'Directory') {
        return [];
      }

      return [name];
    }),
    Array.sort(String.Order),
  );
});

/**
 * The text of the glossary map at the root, if there is one.
 */
const glossaryMap = Effect.fn('glossaryMap')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const mapPath = path.join(root, GLOSSARY_MAP);
  const exists = yield* fileSystem.exists(mapPath);

  if (!exists) {
    return Option.none<string>();
  }

  const text = yield* fileSystem.readFileString(mapPath);

  return Option.some(text);
});

/**
 * The lock file of the vendored skills, which the skills CLI writes at the root.
 */
const SKILLS_LOCK = 'skills-lock.json';

/**
 * The folder the skills CLI installs the skills into, relative to the root.
 */
const SKILLS_FOLDER = '.agents/skills/';

/**
 * The skills lock the skills CLI writes: the installed skills by name.
 */
const SkillsLockSchema = Schema.Struct({
  skills: Schema.Record(Schema.String, Schema.Unknown),
});

/**
 * Decodes the text of the skills lock.
 */
const decodeSkillsLock = Schema.decodeEffect(Schema.fromJsonString(SkillsLockSchema));

/**
 * The folders of the vendored skills, relative to the root, as the skills lock names them; none when there is no lock.
 */
const vendoredFolders = Effect.fn('vendoredFolders')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const lockPath = path.join(root, SKILLS_LOCK);
  const exists = yield* fileSystem.exists(lockPath);

  if (!exists) {
    return Array.empty<string>();
  }

  const text = yield* fileSystem.readFileString(lockPath);
  const lock = yield* decodeSkillsLock(text);

  return Array.map(Record.keys(lock.skills), (name) => {
    return `${SKILLS_FOLDER}${name}/`;
  });
});

/**
 * The tracked text files the text checks read, from one listing of the tracked paths: every one but this package's
 * data files.
 */
const checkedFiles = Effect.fn('checkedFiles')(function* (root: string, paths: readonly string[]) {
  const path = yield* Path.Path;
  const folder = yield* dataFolder();
  const dataPrefix = `${path.relative(root, folder)}/`;

  const checked = Array.filter(paths, (file) => {
    return !pipe(file, String.startsWith(dataPrefix));
  });

  return yield* trackedFiles(root, checked);
});

/**
 * What the broken-link check reads: the checked files, the tracked and the untracked paths, and the vendored skills.
 */
const linksScope = Effect.fn('linksScope')(function* (root: string, files: readonly TrackedFile[], paths: readonly string[]) {
  const untracked = yield* untrackedFilePaths(root);
  const vendored = yield* vendoredFolders(root);

  return {
    files,
    paths,
    untracked,
    vendored,
  };
});

/**
 * Every violation of the repository below the root: the workspaces' locations, names, dependencies and entry modules, the projects'
 * names outside their folders, the retired names, the repository's name, the projects' own files and the broken relative links of the Markdown files. This package's
 * data files are left out of the text checks.
 */
export const repositoryViolations = Effect.fn('repositoryViolations')(function* (root: string) {
  const lists = yield* nameLists();
  const projectNames = yield* projects(root);
  const repository = yield* repositoryAt(root);
  const packages = Array.map(repository.workspaces, checkedWorkspace);
  const paths = yield* trackedFilePaths(root);
  const files = yield* checkedFiles(root, paths);
  const map = yield* glossaryMap(root);
  const links = yield* linksScope(root, files, paths);

  return [
    ...locationViolations(packages, projectNames),
    ...dependencyViolations(packages),
    ...entryModuleViolations(packages),
    ...mentionViolations({
      consumptionPoints: lists.consumptionPoints,
      files,
      projects: projectNames,
    }),
    ...nameViolations(files, lists),
    ...brokenLinkViolations(links),
    ...projectFileViolations({
      glossaryMap: map,
      paths,
      projects: projectNames,
      untracked: links.untracked,
    }),
  ];
});
