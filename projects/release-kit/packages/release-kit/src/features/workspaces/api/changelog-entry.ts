import { Effect, FileSystem, Option, Path } from 'effect';

import { changelogSection, missingEntryBody } from '#src/features/workspaces/model/changelog.ts';
import { ChangelogUnreadable } from '#src/features/workspaces/model/workspace-failures.ts';

/**
 * A workspace's changelog entry for a version, the body of its GitHub Release: the version's section of the
 * `CHANGELOG.md` in the workspace's folder, or a line saying there is none where the file or the section is missing.
 */
export const changelogEntry = Effect.fn('changelogEntry')(
  function* (folder: string, version: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = path.join(folder, 'CHANGELOG.md');
    const exists = yield* fileSystem.exists(file);

    if (!exists) {
      return missingEntryBody(version);
    }

    const text = yield* fileSystem.readFileString(file);

    return Option.getOrElse(changelogSection(text, version), () => {
      return missingEntryBody(version);
    });
  },
  Effect.mapError((error) => {
    return ChangelogUnreadable.make({
      fix: "Make the workspace's `CHANGELOG.md` readable by the user running release-kit.",
      message: `A workspace's changelog could not be read: ${error.message}.`,
    });
  }),
);
