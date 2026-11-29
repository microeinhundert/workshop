import { ByteSize, Option } from 'effect';

import { VIDEO_SIZE_LIMIT } from '#src/features/report/api/mp4-encoding.ts';

/**
 * Where a case's recording appears in the report: uploaded and played inline, or linked as part of the run's
 * artifact.
 */
export type VideoPlacement =
  | {
      readonly kind: 'artifact';
      readonly url: string;
    }
  | {
      readonly kind: 'inline';
      readonly url: string;
    };

/**
 * What decides the placement of one recording: its size, the URL of its upload when it was uploaded, and the URL of
 * the run's artifact when the report is written for one.
 */
interface RecordedVideo {
  readonly artifactUrl: Option.Option<string>;
  readonly size: ByteSize.ByteSize;
  readonly uploadedUrl: Option.Option<string>;
}

/**
 * Whether a recording is small enough for a pull request comment to play inline.
 */
export const isInlineSize = (size: ByteSize.ByteSize) => {
  return ByteSize.isLessThanOrEqualTo(size, VIDEO_SIZE_LIMIT);
};

/**
 * Places a recording: inline when it was uploaded and is within the size limit, else as a link to the run's
 * artifact, else nowhere.
 */
export const placeVideo = ({ artifactUrl, size, uploadedUrl }: RecordedVideo): Option.Option<VideoPlacement> => {
  const inline = Option.map(
    Option.filter(uploadedUrl, () => {
      return isInlineSize(size);
    }),
    (url): VideoPlacement => {
      return {
        kind: 'inline',
        url,
      };
    },
  );

  return Option.orElse(inline, () => {
    return Option.map(artifactUrl, (url): VideoPlacement => {
      return {
        kind: 'artifact',
        url,
      };
    });
  });
};
