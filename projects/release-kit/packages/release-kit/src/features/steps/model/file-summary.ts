import { Array, ByteSize, Function, Option } from 'effect';

import type { FilePublication, FileRejection, FileRelease } from '#src/features/plan/model/file-work.ts';
import type { RecordedFile, ReleaseAsset } from '#src/shared/model/github-records.ts';

/**
 * A release of files the release job drafted, with the files the version is made of and every one its draft then
 * carried.
 */
export interface DraftedFiles {
  readonly assets: readonly ReleaseAsset[];
  readonly files: readonly RecordedFile[];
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
 * A file on a GitHub Release as a summary lists it under its release: its size, the digest GitHub recorded, that a
 * person built it where one did, and who uploaded it, so that a file nobody expected stands out.
 */
const assetItem = (files: readonly RecordedFile[]) => {
  return ({ digest, name, size, uploader }: ReleaseAsset) => {
    const recorded = Option.getOrElse(digest, Function.constant('no digest recorded'));
    const by = Option.getOrElse(uploader, Function.constant('a deleted account'));

    const isOfPerson = Array.some(files, (file) => {
      return file.name === name && file.builder === 'person';
    });

    const built = isOfPerson ? ', built by a person' : '';

    return `  - ${name}: ${ByteSize.format(ByteSize.bytes(size))}, ${recorded}${built}, uploaded by ${by}`;
  };
};

/**
 * A line with what a GitHub Release carries under it, told apart by the release files the version is made of.
 */
const withAssets = (line: string, files: readonly RecordedFile[], assets: readonly ReleaseAsset[]) => {
  return Array.join([line, ...Array.map(assets, assetItem(files))], '\n');
};

/**
 * The lines of a release of files the release job made ready: the deploy job publishes it, or it waits for the files a
 * person attaches.
 */
export const draftedLine = ({ assets, files, release }: DraftedFiles) => {
  const next = Array.match(release.awaited, {
    onEmpty: Function.constant('which the deploy job publishes'),
    onNonEmpty: (names) => {
      return `which waits for a person to attach ${Array.join(names, ', ')}`;
    },
  });

  return withAssets(`- ${release.workspace} ${release.version}: tagged ${release.tag} with a draft GitHub Release of its files, ${next}.`, files, assets);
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
    publication.files,
    assets,
  );
};

/**
 * The line of a rejected version of files whose draft a deploy job deleted.
 */
export const givenUpLine = (rejection: FileRejection) => {
  return `- ${rejection.workspace} ${rejection.version}: rejected; the draft GitHub Release left on ${rejection.tag} is deleted with its files, the tag kept.`;
};
