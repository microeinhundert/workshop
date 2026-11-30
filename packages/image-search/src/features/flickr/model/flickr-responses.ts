import { Schema } from 'effect';

/**
 * A whole number Flickr writes as a number or as text (`"4"`).
 */
const FlickrInt = Schema.Union([Schema.Int, Schema.NumberFromString.check(Schema.isInt())]);

/**
 * A number Flickr writes as a number or as text (`"48.137"`).
 */
const FlickrNumber = Schema.Union([Schema.Finite, Schema.NumberFromString.check(Schema.isFinite())]);

/**
 * The text of a field Flickr wraps as `{ "_content": "…" }`.
 */
const ContentSchema = Schema.Struct({
  _content: Schema.String,
});

/**
 * The failure Flickr answers with, as status 200: its numeric code and message.
 */
export const FlickrFailureSchema = Schema.Struct({
  code: Schema.Int,
  message: Schema.String,
  stat: Schema.Literal('fail'),
});

/**
 * The failure Flickr answers with, as {@link FlickrFailureSchema} decodes it.
 */
export type FlickrFailure = typeof FlickrFailureSchema.Type;

/**
 * The id Flickr gives a photograph: a number.
 */
export const FlickrPhotoIdSchema = Schema.String.check(Schema.isPattern(/^[1-9][0-9]{0,19}$/u)).pipe(Schema.brand('FlickrPhotoId'));

/**
 * The id Flickr gives a photograph, as {@link FlickrPhotoIdSchema} decodes it.
 */
export type FlickrPhotoId = typeof FlickrPhotoIdSchema.Type;

/**
 * One photograph of a Flickr search, with the fields the finder reads. A field of an extra the photograph lacks is left
 * out.
 */
export const FlickrPhotoSchema = Schema.Struct({
  accuracy: Schema.optionalKey(FlickrInt),
  datetaken: Schema.optionalKey(Schema.String),
  datetakengranularity: Schema.optionalKey(FlickrInt),
  datetakenunknown: Schema.optionalKey(FlickrInt),
  height_m: Schema.optionalKey(FlickrInt),
  id: FlickrPhotoIdSchema,
  latitude: Schema.optionalKey(FlickrNumber),
  license: FlickrInt,
  longitude: Schema.optionalKey(FlickrNumber),
  o_height: Schema.optionalKey(FlickrInt),
  o_width: Schema.optionalKey(FlickrInt),
  originalformat: Schema.optionalKey(Schema.String),
  owner: Schema.String,
  ownername: Schema.optionalKey(Schema.String),
  tags: Schema.optionalKey(Schema.String),
  title: Schema.String,
  url_m: Schema.optionalKey(Schema.String),
  width_m: Schema.optionalKey(FlickrInt),
});

/**
 * One photograph of a Flickr search, as {@link FlickrPhotoSchema} decodes it.
 */
export type FlickrPhoto = typeof FlickrPhotoSchema.Type;

/**
 * A Flickr search's answer: the page it answers, how many pages the search has, and its photographs, each left as it
 * came so that one the finder cannot read is counted instead of failing the page.
 */
export const FlickrSearchResponseSchema = Schema.Struct({
  photos: Schema.Struct({
    page: FlickrInt,
    pages: FlickrInt,
    photo: Schema.Array(Schema.Unknown),
  }),
  stat: Schema.Literal('ok'),
});

/**
 * A Flickr search's answer, as {@link FlickrSearchResponseSchema} decodes it.
 */
export type FlickrSearchResponse = typeof FlickrSearchResponseSchema.Type;

/**
 * The answer of `flickr.photos.licenses.getInfo`: every licence Flickr knows, with the address of its terms.
 */
export const FlickrLicencesResponseSchema = Schema.Struct({
  licenses: Schema.Struct({
    license: Schema.Array(
      Schema.Struct({
        id: FlickrInt,
        name: Schema.String,
        url: Schema.String,
      }),
    ),
  }),
  stat: Schema.Literal('ok'),
});

/**
 * The answer of `flickr.photos.licenses.getInfo`, as {@link FlickrLicencesResponseSchema} decodes it.
 */
export type FlickrLicencesResponse = typeof FlickrLicencesResponseSchema.Type;

/**
 * The answer of `flickr.photos.getInfo`, with the fields the detail reads: the licence, the title, the owner, the dates
 * taken with their granularity, whether the owner allows downloads, the tags and the geotag.
 */
export const FlickrInfoResponseSchema = Schema.Struct({
  photo: Schema.Struct({
    dates: Schema.Struct({
      taken: Schema.String,
      takengranularity: FlickrInt,
      takenunknown: FlickrInt,
    }),
    description: Schema.optionalKey(ContentSchema),
    id: FlickrPhotoIdSchema,
    license: FlickrInt,
    location: Schema.optionalKey(
      Schema.Struct({
        accuracy: Schema.optionalKey(FlickrInt),
        latitude: FlickrNumber,
        longitude: FlickrNumber,
      }),
    ),
    owner: Schema.Struct({
      nsid: Schema.String,
      realname: Schema.optionalKey(Schema.String),
      username: Schema.String,
    }),
    tags: Schema.optionalKey(
      Schema.Struct({
        tag: Schema.Array(
          Schema.Struct({
            raw: Schema.String,
          }),
        ),
      }),
    ),
    title: ContentSchema,
    usage: Schema.Struct({
      candownload: FlickrInt,
    }),
  }),
  stat: Schema.Literal('ok'),
});

/**
 * The answer of `flickr.photos.getInfo`, as {@link FlickrInfoResponseSchema} decodes it.
 */
export type FlickrInfoResponse = typeof FlickrInfoResponseSchema.Type;

/**
 * The answer of `flickr.photos.getExif`: the labelled tags of the file's EXIF, each with its raw value.
 */
export const FlickrExifResponseSchema = Schema.Struct({
  photo: Schema.Struct({
    exif: Schema.Array(
      Schema.Struct({
        label: Schema.String,
        raw: ContentSchema,
      }),
    ),
  }),
  stat: Schema.Literal('ok'),
});

/**
 * The answer of `flickr.photos.getExif`, as {@link FlickrExifResponseSchema} decodes it.
 */
export type FlickrExifResponse = typeof FlickrExifResponseSchema.Type;

/**
 * The answer of `flickr.photos.getSizes`: whether the owner allows downloads, and each size with its label and file.
 */
export const FlickrSizesResponseSchema = Schema.Struct({
  sizes: Schema.Struct({
    candownload: FlickrInt,
    size: Schema.Array(
      Schema.Struct({
        height: FlickrInt,
        label: Schema.String,
        source: Schema.String,
        width: FlickrInt,
      }),
    ),
  }),
  stat: Schema.Literal('ok'),
});

/**
 * The answer of `flickr.photos.getSizes`, as {@link FlickrSizesResponseSchema} decodes it.
 */
export type FlickrSizesResponse = typeof FlickrSizesResponseSchema.Type;
