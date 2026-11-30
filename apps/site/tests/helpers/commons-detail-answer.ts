/**
 * The Commons file the snapshot download tests serve: its title and its original's address.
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
 * The Commons API's answer to the detail request of file page 1: a JPEG that is under the given licence, with its
 * original at the given address, its camera's serial numbers in its EXIF, and no restrictions.
 */
export const commonsDetailAnswer = ({ licenceCode, licenceName, originalUrl }: CommonsFileOptions) => {
  return JSON.stringify({
    batchcomplete: true,
    query: {
      pages: [
        {
          imageinfo: [
            {
              commonmetadata: [
                {
                  name: 'BodySerialNumber',
                  value: '0123456789',
                },
              ],
              descriptionurl: 'https://commons.wikimedia.org/wiki/File:Street.jpg',
              extmetadata: {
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
              },
              height: 3000,
              mime: 'image/jpeg',
              size: 5_242_880,
              thumbheight: 1200,
              thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Street.jpg/1600px-Street.jpg',
              thumbwidth: 1600,
              timestamp: '2024-06-03T08:30:00Z',
              url: originalUrl,
              width: 4000,
            },
          ],
          ns: 6,
          pageid: 1,
          title: 'File:Street.jpg',
        },
      ],
    },
  });
};
