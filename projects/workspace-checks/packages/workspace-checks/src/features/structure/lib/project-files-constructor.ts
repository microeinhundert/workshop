// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { Effect, FileSystem, Option, Path, Predicate } from 'effect';

import { checkConstructor } from '#src/features/config/model/check-constructor.ts';
import { NoOptionsSchema } from '#src/features/config/model/no-options.ts';
import { projectFileViolations } from '#src/features/structure/lib/project-files.ts';

/**
 * The text of the file at a path relative to the root, if there is one.
 */
const textAt = Effect.fnUntraced(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const absolute = path.join(root, file);
  const exists = yield* fileSystem.exists(absolute);

  if (!exists) {
    return Option.none<string>();
  }

  const text = yield* fileSystem.readFileString(absolute);

  return Option.some(text);
});

/**
 * `project-files`: every project lacking a file the configuration requires, and, where it keeps glossaries, every
 * project glossary missing from the map and every map entry whose glossary does not exist.
 */
export const PROJECT_FILES_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: Effect.fnUntraced(function* (context) {
        const { glossary } = context.description.projectFiles;

        const glossaryMap = Predicate.isUndefined(glossary) ? Option.none<string>() : yield* textAt(context.root, glossary.map);

        return projectFileViolations({
          glossaryMap,
          layout: context.description.layout,
          paths: context.trackedPaths,
          projectFiles: context.description.projectFiles,
          projects: context.projects,
          untracked: context.untrackedPaths,
        });
      }),
    };
  },
  name: 'project-files',
  options: NoOptionsSchema,
});
