import { Effect, FileSystem, Option, Path } from 'effect';

import { ChangelogUnreadable } from '#src/features/workspaces/model/workspace-failures.ts';
import { changelogSection } from '#src/shared/model/changelog.ts';

/**
 * The body of a GitHub Release whose changelog has no entry for its version.
 */
const missingEntryBody = (version: string) => {
  return `No changelog entry for ${version}.`;
};

/**
 * The body of a version's GitHub Release: the version's section of the `CHANGELOG.md` in its workspace's folder, or a
 * line saying there is none where the file or the section is missing.
 */
export const releaseBody = Effect.fn('releaseBody')(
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
