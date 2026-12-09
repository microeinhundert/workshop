import { Effect, FileSystem, Option, Path, Schema } from 'effect';

import { ChangesetsPreStateSchema } from '#src/shared/model/changeset.ts';
import { ChangesetsFailed } from '#src/shared/model/changesets-failures.ts';

/**
 * Decodes the text of Changesets' `.changeset/pre.json`.
 */
const decodePreState = Schema.decodeEffect(Schema.fromJsonString(ChangesetsPreStateSchema));

/**
 * The failure of a `.changeset/pre.json` the file system could not read (a permission on `.changeset/`, a folder in its
 * place), whose fix is to make it readable, not to delete it.
 */
const unreachable = (error: { readonly message: string }) => {
  return ChangesetsFailed.make({
    fix: 'Make `.changeset/` and `.changeset/pre.json` readable by the user running release-kit.',
    message: `\`.changeset/pre.json\` could not be read: ${error.message}.`,
  });
};

/**
 * The failure of a `.changeset/pre.json` that was read but is not Changesets' pre state, with the reason.
 */
const unreadable = (error: { readonly message: string }) => {
  return ChangesetsFailed.make({
    fix: "Delete `.changeset/pre.json`: a prerelease train is the `prerelease` field of a Project's `release.config.ts`.",
    message: `\`.changeset/pre.json\` could not be read as Changesets' pre state: ${error.message}.`,
  });
};

/**
 * Changesets' own pre mode as `.changeset/pre.json` holds it (`changeset pre enter`), none where there is no such file:
 * release-kit never versions by it, and the plan refuses it.
 */
export const preState = Effect.fn('Changesets.preState')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(root, '.changeset', 'pre.json');
  const exists = yield* fileSystem.exists(file).pipe(Effect.mapError(unreachable));

  if (!exists) {
    return Option.none();
  }

  const text = yield* fileSystem.readFileString(file).pipe(Effect.mapError(unreachable));

  return yield* decodePreState(text).pipe(Effect.asSome, Effect.mapError(unreadable));
});
