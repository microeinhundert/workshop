import { Option, pipe, Schema, String, Struct } from 'effect';

import type { OpenverseImage } from '#src/features/openverse/model/openverse-responses.ts';
import { snapshotOf } from '#src/features/openverse/model/openverse-snapshots.ts';
import { optionalField } from '#src/shared/lib/optional-field.ts';
import { ByteCountSchema, type SnapshotDetail, SnapshotDetailSchema } from '#src/shared/model/snapshot-detail.ts';

/**
 * The download variant of the original, when Openverse names its address over HTTPS: the address and the size in bytes
 * it states, left out when it states none or a negative one, which no file has.
 */
const downloadOf = (image: OpenverseImage) => {
  return pipe(
    Option.fromNullishOr(image.url),
    Option.filter(String.startsWith('https://')),
    Option.map((url) => {
      return {
        ...optionalField('bytes', Option.filter(Option.fromNullishOr(image.filesize), Schema.is(ByteCountSchema))),
        url,
      };
    }),
  );
};

/**
 * An image's detail, as its snapshot with its attribution line, its download variant and the preview Openverse renders;
 * none when its data is no snapshot. Openverse states no EXIF, description, restriction or upload time (`indexed_on` is
 * no upload date), so those stay empty.
 */
export const openverseDetail = (image: OpenverseImage): Option.Option<SnapshotDetail> => {
  return Option.flatMap(snapshotOf(image), (snapshot) => {
    return SnapshotDetailSchema.makeOption({
      ...Struct.omit(snapshot, ['thumbnail']),
      ...optionalField('attribution', Option.filter(Option.fromNullishOr(image.attribution), String.isNonEmpty)),
      ...optionalField('download', downloadOf(image)),
      exif: {},
      preview: snapshot.thumbnail,
      restrictions: [],
    });
  });
};
