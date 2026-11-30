import { Array, Option, pipe, String } from 'effect';

import { commonsExif } from '#src/features/commons/model/commons-exif.ts';
import { isCommonsImageUrl } from '#src/features/commons/model/commons-image-hosts.ts';
import { metadataText } from '#src/features/commons/model/commons-metadata.ts';
import type { CommonsDetailPage, CommonsImageInfo } from '#src/features/commons/model/commons-responses.ts';
import { isImageFile, snapshotFacts, thumbnailOf } from '#src/features/commons/model/commons-snapshot-facts.ts';
import { optionalField } from '#src/features/commons/model/optional-field.ts';
import { type SnapshotDetail, SnapshotDetailSchema } from '#src/shared/model/snapshot-detail.ts';

/**
 * The day of an upload time, as the API writes it: an ISO 8601 time in UTC.
 */
const UPLOAD_DAY = /^(\d{4}-\d{2}-\d{2})T/u;

/**
 * What separates the reuse restrictions a page states.
 */
const RESTRICTION_SEPARATORS = /[|,]/u;

/**
 * The day the file was uploaded, apart from any date it was taken: the day of its upload time.
 */
const uploadDateOf = (info: CommonsImageInfo) => {
  return pipe(
    Option.fromUndefinedOr(info.timestamp),
    Option.flatMap((timestamp) => {
      return Option.fromNullOr(UPLOAD_DAY.exec(timestamp));
    }),
    Option.flatMap(Array.get(1)),
  );
};

/**
 * The download variant of the original, when it is on a host the finder knows: its address and its size in bytes.
 */
const downloadOf = (info: CommonsImageInfo) => {
  return pipe(
    Option.liftPredicate(info.url, isCommonsImageUrl),
    Option.map((url) => {
      return {
        ...optionalField('bytes', Option.fromUndefinedOr(info.size)),
        url,
      };
    }),
  );
};

/**
 * The reuse restrictions the file's page states (`personality`, `trademarked`), one by one, none when it states none.
 */
const restrictionsOf = (info: CommonsImageInfo) => {
  return pipe(
    Array.fromOption(metadataText(info, 'Restrictions')),
    Array.flatMap(String.split(RESTRICTION_SEPARATORS)),
    Array.flatMap((restriction) => {
      return pipe(restriction, String.trim, Option.liftPredicate(String.isNonEmpty), Option.toArray);
    }),
  );
};

/**
 * The file a detail describes: its page, its title, its information and the preview it renders.
 */
interface DetailedFile {
  readonly info: CommonsImageInfo;
  readonly page: CommonsDetailPage;
  readonly preview: SnapshotDetail['preview'];
  readonly title: string;
}

/**
 * A file's detail, as its snapshot facts with its EXIF, upload date, download variant, attribution, description,
 * restrictions and large preview; none when its data is no snapshot.
 */
const detailOf = ({ info, page, preview, title }: DetailedFile) => {
  return SnapshotDetailSchema.makeOption({
    ...snapshotFacts(
      {
        pageid: page.pageid,
        title,
      },
      info,
    ),
    ...optionalField('attribution', metadataText(info, 'Attribution')),
    ...optionalField('description', metadataText(info, 'ImageDescription')),
    ...optionalField('download', downloadOf(info)),
    ...optionalField('uploadDate', uploadDateOf(info)),
    exif: commonsExif(info),
    preview,
    restrictions: restrictionsOf(info),
  });
};

/**
 * The detail of one file the API answered for: none for a page that is missing, has no file, holds a file that is no
 * image or has no preview on an allowed host, or whose data is no snapshot.
 */
export const commonsDetail = (page: CommonsDetailPage): Option.Option<SnapshotDetail> => {
  return pipe(
    Option.all({
      info: Option.flatMap(Option.fromUndefinedOr(page.imageinfo), Array.head),
      title: Option.fromUndefinedOr(page.title),
    }),
    Option.filter(({ info }) => {
      return isImageFile(info);
    }),
    Option.flatMap(({ info, title }) => {
      return Option.flatMap(thumbnailOf(info), (preview) => {
        return detailOf({
          info,
          page,
          preview,
          title,
        });
      });
    }),
  );
};
