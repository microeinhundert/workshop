import { Array, Effect, Function, Option, Predicate } from 'effect';

import type { PlannedRelease } from '#src/features/plan/model/release-plan.ts';
import { ReleaseConflict } from '#src/features/steps/model/step-failures.ts';
import { GitHub } from '#src/shared/api/github.ts';
import type { AssetUpload, GitHubRelease } from '#src/shared/model/github-records.ts';

/**
 * What the `GitHubRelease` step reads of a release: its target, version, commit, tag and prerelease flag.
 */
export type ReleasedVersion = Pick<PlannedRelease, 'commit' | 'prerelease' | 'tag' | 'version' | 'workspace'>;

/**
 * Whether the GitHub Release found on the tag is this release's: it is when its prerelease flag is the release's; one
 * that says otherwise fails naming both.
 */
const matchRelease = (release: ReleasedVersion, found: GitHubRelease) => {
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
const onlyRelease = (release: ReleasedVersion, found: readonly GitHubRelease[]) => {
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
 * The release's built file attached to its GitHub Release. Probe: an asset of the file's name, done when there (a
 * rebuild's file may differ in its digest, so the name is what is compared). Action: upload it; an asset uploaded
 * meanwhile counts as done.
 */
const attachAsset = Effect.fn('attachAsset')(function* (found: GitHubRelease, upload: AssetUpload) {
  const gitHub = yield* GitHub;

  const attached = Array.some(found.assets, (asset) => {
    return asset.name === upload.name;
  });

  if (attached) {
    return;
  }

  yield* gitHub.uploadAsset(found.id, upload).pipe(Effect.catchTag('AssetAlreadyExists', Function.constant(Effect.void)));
});

/**
 * The `GitHubRelease` step: one draft GitHub Release on the tag, its body the version's changelog entry, `make_latest`
 * explicitly false, the prerelease flag set for a prerelease, and the built file attached (an npm tarball, a site's
 * tarball). Probe: the releases on the tag,
 * drafts included; two or more fail ({@link onlyRelease}). GitHub accepts a second draft on the same tag, so probe and
 * action run inside the target's concurrency group, which the reusable workflow holds.
 */
export const githubReleaseStep = Effect.fn('githubReleaseStep')(function* (release: ReleasedVersion, upload: AssetUpload, body: string) {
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

  yield* attachAsset(existing, upload);

  return existing;
});
