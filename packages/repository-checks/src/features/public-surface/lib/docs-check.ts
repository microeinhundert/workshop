import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { changedPaths, mergeBase, ownCommitMessages, untrackedPaths } from '@microeinhundert/git';
import { carriesMarker } from '@microeinhundert/workspaces';
import { Array, Config, Duration, Effect, FileSystem, Option, Path } from 'effect';

import { DocsBehind, NoCommonCommit } from '#src/features/public-surface/lib/docs-check-failures.ts';
import { statesDocsReason } from '#src/features/public-surface/model/docs-reason.ts';
import { refusalText, type UndocumentedChange, undocumentedChanges } from '#src/features/public-surface/model/project-changes.ts';

/**
 * The marker of a module of a project's public surface: what its users meet and its docs describe (a command or a flag,
 * a key of the configuration, an export). The module says so itself (`// @public-surface: <why>`), so no list of them
 * is kept: a new one joins by its marker, and a deleted one is gone from the surface with its file.
 */
const PUBLIC_SURFACE = 'public-surface';

/**
 * The variable that names the file with the description of the pull request CI checks. A file and no text of its own,
 * since a description can be longer than a variable may be on Linux.
 */
const DESCRIPTION_FILE_VARIABLE = 'PULL_REQUEST_DESCRIPTION_FILE';

/**
 * How long git may take to list what changed.
 */
const GIT_DEADLINE = Duration.seconds(30);

/**
 * How many modules are read at once.
 */
const READS = 16;

/**
 * Whether a file of the repository is there and carries the marker of the public surface.
 */
const isPublicSurface = Effect.fnUntraced(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* absentWhenMissing(fileSystem.readFileString(path.join(root, file)));

  return Option.exists(text, (found) => {
    return carriesMarker(found, PUBLIC_SURFACE);
  });
});

/**
 * A change with only its modules of the public surface, none for a project without a docs site.
 */
const surfaceChange = Effect.fnUntraced(function* (root: string, change: UndocumentedChange) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const hasDocs = yield* fileSystem.exists(path.join(root, change.docs));

  if (!hasDocs) {
    return [];
  }

  const modules = yield* Effect.filter(
    change.modules,
    (file) => {
      return isPublicSurface(root, file);
    },
    {
      concurrency: READS,
    },
  );

  if (Array.isReadonlyArrayEmpty(modules)) {
    return [];
  }

  return [
    {
      ...change,
      modules,
    },
  ];
});

/**
 * The commit where the branch left a base.
 */
const forkPointOf = Effect.fnUntraced(function* (root: string, base: string) {
  const forkPoint = yield* mergeBase(root, base, GIT_DEADLINE);

  return yield* Effect.fromOption(forkPoint, () => {
    return NoCommonCommit.make({
      message: `This branch has no commit in common with ${base}.`,
    });
  });
});

/**
 * The files that changed since a commit: what was committed since, what
 * is not committed and what git does not track yet, each once.
 */
const branchChanges = Effect.fn('branchChanges')(function* (root: string, forkPoint: string) {
  const changed = yield* changedPaths(
    root,
    {
      base: forkPoint,
    },
    GIT_DEADLINE,
  );

  const untracked = yield* untrackedPaths(root, GIT_DEADLINE);

  // A file taken out of the index and left on disk is in both lists.
  return Array.dedupe(Array.appendAll(changed, untracked));
});

/**
 * The texts that may say why no doc changes: in CI the description of the pull request alone, where the
 * owner reads the reason before the merge, and elsewhere the messages of the commits the branch made.
 */
const reasonTexts = Effect.fnUntraced(function* (root: string, forkPoint: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const descriptionFile = yield* Config.String(DESCRIPTION_FILE_VARIABLE).pipe(Config.option);

  if (Option.isSome(descriptionFile)) {
    const description = yield* fileSystem.readFileString(descriptionFile.value);

    return [description];
  }

  return yield* ownCommitMessages(root, forkPoint, GIT_DEADLINE);
});

/**
 * Checks that the docs of every project moved with its public surface since the branch left a base: fails with
 * `DocsBehind` where a module of a project's surface changed, no page of its docs did and nothing says why. The
 * generated reference, which git ignores, is no such page.
 */
export const checkDocs = Effect.fn('checkDocs')(function* (root: string, base: string) {
  const forkPoint = yield* forkPointOf(root, base);
  const changed = yield* branchChanges(root, forkPoint);

  const changes = yield* Effect.forEach(
    undocumentedChanges(changed),
    (change) => {
      return surfaceChange(root, change);
    },
    {
      concurrency: 1,
    },
  );

  const behind = Array.flatten(changes);

  if (Array.isReadonlyArrayEmpty(behind)) {
    return;
  }

  const texts = yield* reasonTexts(root, forkPoint);

  if (!Array.some(texts, statesDocsReason)) {
    return yield* DocsBehind.make({
      message: refusalText(behind),
    });
  }
});
