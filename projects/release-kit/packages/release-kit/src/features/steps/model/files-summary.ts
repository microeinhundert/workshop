import { Array, ByteSize, Function, Option } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import type { FilePublication, FileRejection, FileRelease } from '#src/features/plan/model/files-plan.ts';
import { pagesTargetOf } from '#src/features/plan/model/release-lanes.ts';
import type { RecordedFile, ReleaseAsset } from '#src/shared/model/github-records.ts';

/**
 * A release of files the release job drafted, with the files
 * the version is made of and every one its draft then carried.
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
 * What happens next to a release of files the release job made ready: the job itself
 * publishes it with the site of the same workspace, or the deploy job does, or it
 * waits for the files a person attaches, for npm to publish the version, or for both.
 */
const nextOf = (config: ReleaseConfig, { awaited, npmPublished, workspace }: FileRelease) => {
  if (Option.isSome(pagesTargetOf(config, workspace))) {
    return 'which is published with the site';
  }

  const onPerson = Array.match(awaited, {
    onEmpty: Array.empty<string>,
    onNonEmpty: (names) => {
      return [`for a person to attach ${Array.join(names, ', ')}`];
    },
  });

  const waits = npmPublished === false ? [...onPerson, 'for npm to publish the version'] : onPerson;

  return Array.match(waits, {
    onEmpty: Function.constant('which the deploy job publishes'),
    onNonEmpty: (words) => {
      return `which waits ${Array.join(words, ' and ')}`;
    },
  });
};

/**
 * The lines of a release of files the release job made ready, and what happens next to it ({@link nextOf}).
 */
export const draftedLine = (config: ReleaseConfig) => {
  return ({ assets, files, release }: DraftedFiles) => {
    const next = nextOf(config, release);

    return withAssets(`- ${release.workspace} ${release.version}: tagged ${release.tag} with a draft GitHub Release of its files, ${next}.`, files, assets);
  };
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
 * The line of a rejected version of files whose draft a deploy
 * job deleted, or whose Deployment alone it still had to close.
 */
export const givenUpLine = (rejection: FileRejection) => {
  return `- ${rejection.workspace} ${rejection.version}: rejected; no draft GitHub Release is left on ${rejection.tag}, its files deleted with it and the tag kept.`;
};
