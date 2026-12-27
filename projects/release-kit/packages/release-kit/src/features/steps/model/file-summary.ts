import { Array, ByteSize, Function, Option } from 'effect';

import type { FilePublication, FileRejection, FileRelease } from '#src/features/plan/model/file-work.ts';
import type { ReleaseAsset } from '#src/shared/model/github-records.ts';

/**
 * A release of files the release job drafted, with every file its draft then carried.
 */
export interface DraftedFiles {
  readonly assets: readonly ReleaseAsset[];
  readonly release: FileRelease;
}

/**
 * A version of files a deploy job published, with every file its GitHub Release carries.
 */
export interface PublishedFiles {
  readonly assets: readonly ReleaseAsset[];
  readonly publication: FilePublication;
}

/**
 * A file on a GitHub Release as a summary lists it under its release: its size, the digest GitHub recorded and who
 * uploaded it, so that a file nobody expected stands out.
 */
const assetItem = ({ digest, name, size, uploader }: ReleaseAsset) => {
  const recorded = Option.getOrElse(digest, Function.constant('no digest recorded'));
  const by = Option.getOrElse(uploader, Function.constant('a deleted account'));

  return `  - ${name}: ${ByteSize.format(ByteSize.bytes(size))}, ${recorded}, uploaded by ${by}`;
};

/**
 * A line with the files of its release under it.
 */
const withAssets = (line: string, assets: readonly ReleaseAsset[]) => {
  return Array.join([line, ...Array.map(assets, assetItem)], '\n');
};

/**
 * The lines of a release of files the release job made ready.
 */
export const draftedLine = ({ assets, release }: DraftedFiles) => {
  return withAssets(`- ${release.workspace} ${release.version}: tagged ${release.tag} with a draft GitHub Release of its files, which the deploy job publishes.`, assets);
};

/**
 * The lines of a version of files a deploy job published.
 */
export const publishedLine = ({ assets, publication }: PublishedFiles) => {
  const released = `- ${publication.workspace} ${publication.version}: released into ${publication.lane}, its GitHub Release on ${publication.tag} published`;

  return withAssets(
    Option.match(Option.fromUndefinedOr(publication.newer), {
      onNone: () => {
        return `${released}.`;
      },
      onSome: (newer) => {
        return `${released} without the latest badge, since ${newer} is the newer release.`;
      },
    }),
    assets,
  );
};

/**
 * The line of a rejected version of files whose draft a deploy job deleted.
 */
export const givenUpLine = (rejection: FileRejection) => {
  return `- ${rejection.workspace} ${rejection.version}: rejected; the draft GitHub Release left on ${rejection.tag} is deleted with its files, the tag kept.`;
};
