import { Array, Effect, Function, Option, Predicate } from 'effect';

import type { PlannedRelease } from '#src/features/plan/model/release-plan.ts';
import { RERUN_LIMIT } from '#src/features/plan/model/rerun-limit.ts';
import { ReleaseConflict } from '#src/features/steps/model/step-failures.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { readRunPlace, rerunWords, type RunPlace } from '#src/shared/api/run-place.ts';
import { type AssetUpload, type GitHubRelease, type ReleaseAsset, type UploadProgress, wholeAsset } from '#src/shared/model/github-records.ts';

/**
 * What the `GitHubRelease` step reads of a release: its target, version, commit, tag and prerelease flag.
 */
type ReleasedVersion = Pick<PlannedRelease, 'commit' | 'prerelease' | 'tag' | 'version' | 'workspace'>;

/**
 * Whether the GitHub Release found on the tag is this release's: it is when its
 * prerelease flag is the release's; one that says otherwise fails naming both.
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
 * A file a GitHub Release carries whole: as GitHub recorded it, and whether it was there before this run.
 */
interface AttachedAsset {
  readonly asset: ReleaseAsset;
  readonly kept: boolean;
}

/**
 * Told how far an upload is after each piece of the file.
 */
type OnUploadProgress = (progress: UploadProgress) => Effect.Effect<void>;

/**
 * Attaches a file to a GitHub Release as it was read. Probe: a whole asset of the file's name,
 * done when there (a rebuild's file may differ in its digest, so the name is what is compared).
 * Action: delete what an upload that broke off left under the name, then upload the file.
 */
const attachOnce = Effect.fnUntraced(function* (found: GitHubRelease, upload: AssetUpload, onProgress: OnUploadProgress) {
  const whole = wholeAsset(found, upload.name);

  if (Option.isSome(whole)) {
    const attached: AttachedAsset = {
      asset: whole.value,
      kept: true,
    };

    return attached;
  }

  const gitHub = yield* GitHub;

  const leftBehind = Array.filter(found.assets, (asset) => {
    return asset.name === upload.name;
  });

  yield* Effect.forEach(
    leftBehind,
    (asset) => {
      return gitHub.deleteAsset(asset.id);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  const attached: AttachedAsset = {
    asset: yield* gitHub.uploadAsset(found.id, upload, onProgress),
    kept: false,
  };

  return attached;
});

/**
 * The step that brings back a deleted draft, which only the release job makes.
 */
const redraftFix = (place: RunPlace) => {
  if (place !== 'machine') {
    return 'Rerun the job, which drafts the GitHub Release again; check who deleted it.';
  }

  return `Check who deleted it. Rerun the run that made its tag, which drafts it again, then run the command again. ${RERUN_LIMIT}`;
};

/**
 * A GitHub Release as GitHub holds it now, failing where it was deleted since it was read.
 */
const readAgain = Effect.fnUntraced(function* (found: GitHubRelease, upload: AssetUpload) {
  const gitHub = yield* GitHub;
  const place = yield* readRunPlace;
  const releases = yield* gitHub.releases(found.tag);

  const current = Array.findFirst(releases, (candidate) => {
    return candidate.id === found.id;
  });

  return yield* Effect.fromOption(current, () => {
    return ReleaseConflict.make({
      fix: redraftFix(place),
      message: `The GitHub Release of ${found.tag} was deleted while ${upload.name} was attached to it.`,
    });
  });
});

/**
 * The release's built file attached to its GitHub Release ({@link attachOnce}), `onProgress` told how far an upload is.
 * Where GitHub refuses the upload because an asset took the name meanwhile, the release is read again and the file
 * attached to what it shows: a whole asset counts as done, a half-uploaded one is replaced. A second such refusal
 * fails. Answers with the file as GitHub recorded it, and whether it was there already.
 */
export const attachAsset = Effect.fn('attachAsset')(function* (found: GitHubRelease, upload: AssetUpload, onProgress: OnUploadProgress = Function.constant(Effect.void)) {
  const place = yield* readRunPlace;

  return yield* attachOnce(found, upload, onProgress).pipe(
    Effect.catchTag('AssetAlreadyExists', () => {
      return Effect.flatMap(readAgain(found, upload), (current) => {
        return attachOnce(current, upload, onProgress);
      });
    }),
    Effect.catchTag('AssetAlreadyExists', ({ asset }) => {
      return ReleaseConflict.make({
        fix: `Check the assets of the GitHub Release of ${found.tag} and who else uploads to it, delete ${asset} there if it is not whole, and ${rerunWords(place)}.`,
        message: `GitHub refused ${asset} on the GitHub Release of ${found.tag} twice because a file of that name exists, but does not show it whole.`,
      });
    }),
  );
});

/**
 * The one GitHub Release on a release's tag, made as a draft where there is none: its body the version's changelog
 * entry, `make_latest` explicitly false, the prerelease flag set for a prerelease. Probe: the releases on the tag,
 * drafts included; two or more fail ({@link onlyRelease}). GitHub accepts a second draft on the same tag, so probe and
 * action run inside the Project's concurrency group of releases, which the reusable workflow holds.
 */
export const draftRelease = Effect.fn('draftRelease')(function* (release: ReleasedVersion, body: string) {
  const gitHub = yield* GitHub;
  const found = yield* gitHub.releases(release.tag);
  const only = yield* onlyRelease(release, found);

  return yield* Option.match(only, {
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
});

/**
 * The `GitHubRelease` step of a release of one built file, an npm tarball or a site's: the GitHub Release on its tag
 * ({@link draftRelease}) with the file attached ({@link attachAsset}).
 */
export const githubReleaseStep = Effect.fn('githubReleaseStep')(function* (release: ReleasedVersion, upload: AssetUpload, body: string) {
  const existing = yield* draftRelease(release, body);

  yield* attachAsset(existing, upload);

  return existing;
});
