import { ByteSize, Schema } from 'effect';

/**
 * The Commons file the snapshot download tests serve: its original's address.
 */
export const ORIGINAL_ADDRESS = 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Street.jpg';

/**
 * How the file in a Commons detail answer is licensed and where its original is.
 */
interface CommonsFileOptions {
  readonly licenceCode: string;
  readonly licenceName: string;
  readonly originalUrl: string;
}

/**
 * Encodes a Commons answer as JSON text.
 */
const encodeAnswer = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * The extended metadata of the file: its creator, its licence and its title.
 */
const extendedMetadata = ({ licenceCode, licenceName }: CommonsFileOptions) => {
  return {
    Artist: {
      value: 'Ada Example',
    },
    License: {
      value: licenceCode,
    },
    LicenseShortName: {
      value: licenceName,
    },
    LicenseUrl: {
      value: 'https://creativecommons.org/licenses/by-sa/4.0',
    },
    ObjectName: {
      value: 'Street in Munich',
    },
  };
};

/**
 * What Commons says of the file: a JPEG of 4000 by 3000 pixels with its original at the given address, its preview, its
 * metadata and its camera's serial number in its EXIF.
 */
const imageInfo = (options: CommonsFileOptions) => {
  return {
    commonmetadata: [
      {
        name: 'BodySerialNumber',
        value: '0123456789',
      },
    ],
    descriptionurl: 'https://commons.wikimedia.org/wiki/File:Street.jpg',
    extmetadata: extendedMetadata(options),
    height: 3000,
    mime: 'image/jpeg',
    size: ByteSize.toNumberUnsafe(ByteSize.mebibytes(5)),
    thumbheight: 1200,
    thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Street.jpg/1600px-Street.jpg',
    thumbwidth: 1600,
    timestamp: '2024-06-03T08:30:00Z',
    url: options.originalUrl,
    width: 4000,
  };
};

/**
 * The Commons API's answer to the detail request of file page 1, as JSON text: a JPEG under the given licence, with its
 * original at the given address and no restrictions.
 */
export const commonsDetailAnswer = (options: CommonsFileOptions) => {
  return encodeAnswer({
    batchcomplete: true,
    query: {
      pages: [
        {
          imageinfo: [imageInfo(options)],
          ns: 6,
          pageid: 1,
          title: 'File:Street.jpg',
        },
      ],
    },
  });
};
