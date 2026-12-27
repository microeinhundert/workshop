import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Path } from 'effect';

import { declaredFiles } from '#src/features/observe/lib/observe-files.ts';
import type { FileRelease } from '#src/features/plan/model/file-work.ts';
import { filesWorkspace } from '#src/features/steps/lib/file-build.ts';
import { attachAsset, draftRelease } from '#src/features/steps/lib/github-release-step.ts';
import type { ReleasedProject } from '#src/features/steps/lib/release-stages.ts';
import { tagStep } from '#src/features/steps/lib/tag-step.ts';
import type { BuiltArtifact } from '#src/features/steps/model/artifact.ts';
import { type BuiltFiles, requireBuiltFiles } from '#src/features/steps/model/file-artifacts.ts';
import type { DraftedFiles } from '#src/features/steps/model/file-summary.ts';
import type { ReleaseOutcome } from '#src/features/steps/model/run-summary.ts';
import { ReleaseConflict } from '#src/features/steps/model/step-failures.ts';
import { changelogEntry } from '#src/features/workspaces/api/changelog-entry.ts';
import { GitHub } from '#src/shared/api/github.ts';

/**
 * The releases of files among some whose npm sibling was not freed on a rejection the plan did not know of: a version
 * npm will never have is neither tagged nor drafted for its files, and never waits for them.
 */
export const withoutRefused = (files: readonly FileRelease[], outcomes: readonly ReleaseOutcome[]) => {
  const refused = Array.filter(outcomes, ({ publish }) => {
    return publish === 'refused';
  });

  return Array.filter(files, (candidate) => {
    return !Array.some(refused, ({ release }) => {
      return release.workspace === candidate.workspace && release.version === candidate.version;
    });
  });
};

/**
 * What the run's jobs made for the releases of files the plan makes, or the failure that names the first file none of
 * them made. The release job asks before its first write.
 */
export const builtFiles = (artifacts: readonly BuiltArtifact[], releases: readonly FileRelease[]) => {
  return Effect.forEach(
    releases,
    (release) => {
      return Effect.fromResult(requireBuiltFiles(artifacts, release));
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * Tags a release of files on the released commit and finds or makes its draft GitHub Release, with the version's
 * changelog entry. A GitHub Release somebody published meanwhile is refused, since a published one never changes.
 */
const openDraft = Effect.fn('openDraft')(function* (root: string, workspace: Workspace, release: FileRelease) {
  const path = yield* Path.Path;
  const body = yield* changelogEntry(path.join(root, workspace.folder), release.version);

  yield* tagStep(release);

  const found = yield* draftRelease(release, body);

  if (!found.draft) {
    return yield* ReleaseConflict.make({
      fix: `Check who published it, then release a new version of ${release.workspace}, which carries every file.`,
      message: `The GitHub Release on ${release.tag} was published without ${Array.join([...release.files, ...release.awaited], ', ')}, and nothing is attached to a published GitHub Release.`,
    });
  }

  return found;
});

/**
 * The `Tag` and `GitHubRelease` steps of a release of files: the tag and the draft ({@link openDraft}), then each file
 * of the workflow the draft lacks attached, a half-uploaded one replaced and a whole one kept. Answers with the files
 * the draft then carries; the deploy job publishes it, once a person attached theirs where the version has some.
 */
const draftFiles = Effect.fn('draftFiles')(function* ({ root, targets }: Pick<ReleasedProject, 'root' | 'targets'>, { files, release }: BuiltFiles) {
  const gitHub = yield* GitHub;
  const { target, workspace } = yield* filesWorkspace(targets, release.workspace);
  const found = yield* openDraft(root, workspace, release);

  yield* Effect.forEach(
    files,
    ({ file }) => {
      return attachAsset(found, file);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  const releases = yield* gitHub.releases(release.tag);

  const drafted: DraftedFiles = {
    assets: Array.flatMap(releases, ({ assets }) => {
      return assets;
    }),
    files: declaredFiles(target, release.version),
    release,
  };

  return drafted;
});

/**
 * The `Tag` and `GitHubRelease` steps of each release of files ({@link draftFiles}).
 */
export const releaseFiles = Effect.fn('releaseFiles')(function* (project: Pick<ReleasedProject, 'root' | 'targets'>, built: readonly BuiltFiles[]) {
  return yield* Effect.forEach(
    built,
    (release) => {
      return draftFiles(project, release);
    },
    {
      concurrency: 1,
    },
  );
});
