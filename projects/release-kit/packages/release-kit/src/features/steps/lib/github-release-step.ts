import { Array, Effect, Function, Option, Path, Predicate } from 'effect';

import type { PlannedRelease } from '#src/features/plan/model/release-plan.ts';
import type { Artifact } from '#src/features/steps/model/artifact.ts';
import { ReleaseConflict } from '#src/features/steps/model/step-failures.ts';
import { GitHub } from '#src/shared/api/github.ts';
import type { GitHubRelease } from '#src/shared/model/github-records.ts';

/**
 * Whether the GitHub Release found on the tag is this release's: it is when its prerelease flag is the release's; one
 * that says otherwise fails naming both.
 */
const matchRelease = (release: PlannedRelease, found: GitHubRelease) => {
  if (found.prerelease === release.prerelease) {
    return Effect.succeed(found);
  }

  return Effect.fail(
    ReleaseConflict.make({
      fix: `Correct the prerelease flag of the GitHub Release on ${release.tag}, or delete it if it was made by hand, and rerun.`,
      message: `The GitHub Release on ${release.tag} has prerelease ${found.prerelease}, but this run releases ${release.workspace} ${release.version} with prerelease ${release.prerelease}.`,
    }),
  );
};

/**
 * The one GitHub Release on the release's tag, none where it has none. GitHub accepts a second draft on a tag, which
 * the concurrency group keeps release-kit from making; two or more mean someone else made one, and fail naming them.
 */
const onlyRelease = (release: PlannedRelease, found: readonly GitHubRelease[]) => {
  if (Predicate.isTupleOfAtLeast(found, 2)) {
    const ids = Array.join(
      Array.map(found, (candidate) => {
        return `${candidate.id}`;
      }),
      ', ',
    );

    return Effect.fail(
      ReleaseConflict.make({
        fix: `Delete the extra GitHub Releases on ${release.tag}, keeping the one that is this release's, and rerun.`,
        message: `The tag ${release.tag} has ${found.length} GitHub Releases (${ids}), but a release has one.`,
      }),
    );
  }

  return Effect.succeed(Array.head(found));
};

/**
 * The release's tarball attached to its GitHub Release. Probe: an asset of the tarball's name, done when there (a
 * rebuild's tarball may differ in its digest, so the name is what is compared). Action: upload it; an asset uploaded
 * meanwhile counts as done.
 */
const attachTarball = Effect.fn('attachTarball')(function* (found: GitHubRelease, artifact: Artifact) {
  const gitHub = yield* GitHub;
  const path = yield* Path.Path;
  const name = path.basename(artifact.tarball.file);

  const attached = Array.some(found.assets, (asset) => {
    return asset.name === name;
  });

  if (attached) {
    return;
  }

  yield* gitHub
    .uploadAsset(found.id, {
      file: artifact.tarball.file,
      name,
    })
    .pipe(Effect.catchTag('AssetAlreadyExists', Function.constant(Effect.void)));
});

/**
 * The `GitHubRelease` step: one draft GitHub Release on the tag, its body the version's changelog entry, `make_latest`
 * explicitly false, the prerelease flag set for a prerelease, and the tarball attached. Probe: the releases on the tag,
 * drafts included; two or more fail ({@link onlyRelease}). GitHub accepts a second draft on the same tag, so probe and
 * action run inside the target's concurrency group, which the reusable workflow holds.
 */
export const githubReleaseStep = Effect.fn('githubReleaseStep')(function* (release: PlannedRelease, artifact: Artifact, body: string) {
  const gitHub = yield* GitHub;
  const found = yield* gitHub.releases(release.tag);
  const only = yield* onlyRelease(release, found);

  const existing = yield* Option.match(only, {
    onNone: () => {
      return gitHub.createRelease({
        body,
        commit: release.commit,
        draft: true,
        makeLatest: false,
        name: release.tag,
        prerelease: release.prerelease,
        tag: release.tag,
      });
    },
    onSome: (first) => {
      return matchRelease(release, first);
    },
  });

  yield* attachTarball(existing, artifact);
});
