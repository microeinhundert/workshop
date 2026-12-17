import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';

/**
 * Whether publishing a release's GitHub Release makes it the repository's latest (`make_latest`): only where the
 * Project claims the badge (`github.latest`) and the release is no prerelease.
 */
export const claimsLatest = (config: ReleaseConfig, release: { readonly prerelease: boolean }) => {
  return config.github?.latest === true && !release.prerelease;
};
