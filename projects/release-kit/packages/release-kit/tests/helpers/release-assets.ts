import { Array, DateTime, Function, Number, Option, pipe, Struct } from 'effect';

import type { GitHubRelease, ReleaseAsset } from '#src/shared/model/github-records.ts';

/**
 * When every asset of the fake and the scripted GitHub was uploaded.
 */
const UPLOADED_AT = pipe(DateTime.make('2026-12-01T09:30:00Z'), Option.getOrThrow);

/**
 * The file a release carries first, whole, as the fake GitHub records it: no digest, uploaded by the workflow. The
 * asset's id is its release's times a hundred, as the scripted GitHub numbers assets.
 */
export const attachedAsset = (release: number, name: string): ReleaseAsset => {
  return {
    createdAt: UPLOADED_AT,
    digest: Option.none(),
    id: release * 100,
    name,
    size: 1024,
    state: 'uploaded',
    uploader: Option.some('github-actions[bot]'),
  };
};

/**
 * The asset an upload adds to the release of an id: numbered as {@link attachedAsset}
 * does where the release has none, and after its newest otherwise.
 */
export const uploadedAsset = (releases: readonly GitHubRelease[], id: number, name: string): ReleaseAsset => {
  const asset = attachedAsset(id, name);

  const newest = pipe(
    releases,
    Array.findFirst((release) => {
      return release.id === id;
    }),
    Option.flatMap((release) => {
      return Array.last(release.assets);
    }),
  );

  return Option.match(newest, {
    onNone: Function.constant(asset),
    onSome: (last) => {
      return Struct.assign(asset, {
        id: Number.increment(last.id),
      });
    },
  });
};

/**
 * What GitHub leaves of a file whose upload broke off: the asset's name, without its bytes.
 */
export const halfUploadedAsset = (release: number, name: string): ReleaseAsset => {
  return Struct.assign(attachedAsset(release, name), {
    size: 0,
    state: 'starter',
  });
};

/**
 * Releases whose every asset was only half uploaded.
 */
export const halfUploaded = (releases: readonly GitHubRelease[]) => {
  return Array.map(releases, (release) => {
    return Struct.assign(release, {
      assets: Array.map(release.assets, (asset) => {
        return halfUploadedAsset(release.id, asset.name);
      }),
    });
  });
};
