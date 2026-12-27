import { Array, Effect, Option } from 'effect';

import { SiteAssetAltered } from '#src/features/steps/model/step-failures.ts';
import { fileDigest } from '#src/shared/api/content-digest.ts';
import { GitHub } from '#src/shared/api/github.ts';
import type { GitHubRelease } from '#src/shared/model/github-records.ts';
import { SiteCommandFailed } from '#src/shared/model/site-failures.ts';

/**
 * The content digest of a downloaded file, as `sha256:<hex>`.
 */
const downloadedDigest = (file: string) => {
  return Effect.mapError(fileDigest(file), (error) => {
    return SiteCommandFailed.make({
      fix: 'Check that the runner can read there, then rerun the job.',
      message: `The downloaded site build ${file} could not be read: ${error.message}.`,
    });
  });
};

/**
 * Downloads a release's site build of a name into a file and checks its bytes against the digest GitHub recorded at
 * its upload, failing `SiteAssetAltered` where they differ; an asset GitHub recorded no digest for is taken as it is.
 */
export const downloadSite = Effect.fn('downloadSite')(function* (release: GitHubRelease, name: string, file: string) {
  const gitHub = yield* GitHub;

  yield* gitHub.downloadAsset(release.id, name, file);

  const recorded = Array.findFirst(release.assets, (asset) => {
    if (asset.name !== name) {
      return Option.none();
    }

    return asset.digest;
  });

  if (Option.isNone(recorded)) {
    return;
  }

  const found = yield* downloadedDigest(file);

  if (found !== recorded.value) {
    return yield* SiteAssetAltered.make({
      fix: `Release a new version, whose release attaches a new site build; check who can write to the release of ${release.tag}.`,
      message: `The site build ${name} on GitHub Release ${release.tag} reads as ${found}, not the ${recorded.value} GitHub recorded at its upload, so it is not deployed.`,
    });
  }
});
