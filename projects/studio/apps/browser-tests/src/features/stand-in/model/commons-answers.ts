import { Array, ByteSize, pipe, String } from 'effect';

/**
 * How many photographs the fake Commons finds for any search: more than the gallery's first screen shows, so the
 * lightbox has photographs to move through, and fewer than a page of Commons holds, so the results end.
 */
export const COMMONS_FILE_COUNT = 8;

/**
 * The page id of the first photograph the fake Commons holds; the others follow it.
 */
export const COMMONS_FIRST_PAGE_ID = 1001;

/**
 * The day every photograph's description states it was taken, inside the finder's capture window on the Site's fixed
 * clock.
 */
const TAKEN_ON = '2024-06-02';

/**
 * The name of the photograph with a page id, as the title of its file page: `Biergarten 1`, `Biergarten 2`, ...
 */
const nameOf = (pageId: number) => {
  return `Biergarten ${pageId - COMMONS_FIRST_PAGE_ID + 1}`;
};

/**
 * The file name of the photograph with a page id.
 */
const fileOf = (pageId: number) => {
  return `${pipe(nameOf(pageId), String.replace(' ', '_'))}.jpg`;
};

/**
 * The extended metadata every photograph carries, as the Commons API answers it for a search: its name, creator,
 * capture day and licence (shaped like the trimmed answers in
 * `projects/studio/packages/image-search/tests/features/commons/fixtures/`).
 */
const extendedMetadata = (pageId: number) => {
  return {
    Artist: {
      value: 'Ada Example',
    },
    DateTimeOriginal: {
      value: `${TAKEN_ON} 18:30:00`,
    },
    License: {
      value: 'cc-by-sa-4.0',
    },
    LicenseShortName: {
      value: 'CC BY-SA 4.0',
    },
    LicenseUrl: {
      value: 'https://creativecommons.org/licenses/by-sa/4.0',
    },
    ObjectName: {
      value: nameOf(pageId),
    },
  };
};

/**
 * The file information a search answers for a photograph: its size, media type and addresses, with a 640 px preview.
 */
const searchImageInfo = (pageId: number) => {
  return {
    descriptionurl: `https://commons.wikimedia.org/wiki/File:${fileOf(pageId)}`,
    extmetadata: extendedMetadata(pageId),
    height: 3000,
    mime: 'image/jpeg',
    thumbheight: 480,
    thumburl: `https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/${fileOf(pageId)}/640px-${fileOf(pageId)}`,
    thumbwidth: 640,
    url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${fileOf(pageId)}`,
    width: 4000,
  };
};

/**
 * What a search of the fake Commons answers: its photographs in order, and no continuation.
 */
export const commonsSearchAnswer = {
  batchcomplete: true,
  query: {
    pages: Array.makeBy(COMMONS_FILE_COUNT, (index) => {
      return {
        imageinfo: [searchImageInfo(COMMONS_FIRST_PAGE_ID + index)],
        index: index + 1,
        ns: 6,
        pageid: COMMONS_FIRST_PAGE_ID + index,
        title: `File:${fileOf(COMMONS_FIRST_PAGE_ID + index)}`,
      };
    }),
  },
};

/**
 * The camera's position and metadata a detail adds to the file information of a search.
 */
const CAMERA_DETAIL = {
  commonmetadata: [
    {
      name: 'Make',
      value: 'FUJIFILM',
    },
    {
      name: 'Model',
      value: 'X100V',
    },
  ],
  coordinates: [
    {
      globe: 'earth',
      lat: 48.1351,
      lon: 11.582,
      primary: true,
      type: 'camera',
    },
  ],
};

/**
 * The file information a detail answers for a photograph: the information of a search with its upload time, its size,
 * a 1600 px preview, the attribution and the camera's metadata.
 */
const detailImageInfo = (pageId: number) => {
  return {
    ...searchImageInfo(pageId),
    commonmetadata: CAMERA_DETAIL.commonmetadata,
    extmetadata: {
      ...extendedMetadata(pageId),
      Attribution: {
        value: 'Ada Example / Wikimedia Commons',
      },
    },
    size: ByteSize.toNumberUnsafe(ByteSize.mebibytes(5)),
    thumbheight: 1200,
    thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${fileOf(pageId)}/1600px-${fileOf(pageId)}`,
    thumbwidth: 1600,
    timestamp: '2024-06-03T08:30:00Z',
  };
};

/**
 * What the fake Commons answers for the detail of one photograph, with the camera's position.
 */
export const commonsDetailAnswer = (pageId: number) => {
  return {
    batchcomplete: true,
    query: {
      pages: [
        {
          coordinates: CAMERA_DETAIL.coordinates,
          imageinfo: [detailImageInfo(pageId)],
          ns: 6,
          pageid: pageId,
          title: `File:${fileOf(pageId)}`,
        },
      ],
    },
  };
};
