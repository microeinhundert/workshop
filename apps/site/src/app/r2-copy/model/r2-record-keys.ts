import { Array, Option, Schema, String } from 'effect';

/**
 * The prefix every user's objects share in the R2 layout: `users/<user>/`.
 */
export const USERS_PREFIX = 'users/';

/**
 * The JSON record a bucket key of the R2 layout names, with the owner its key prefix names: a draft under `drafts/`,
 * a generation or group record under `jobs/`, the sealed BFL key at `credential` and the cached dimensions of a
 * preview version at `previews/<draft>/<request>/<version>/info`. Every other key holds image bytes.
 */
export const R2RecordKeySchema = Schema.TaggedUnion({
  Credential: {
    userId: Schema.String,
  },
  Draft: {
    userId: Schema.String,
  },
  Job: {
    userId: Schema.String,
  },
  PreviewDimensions: {
    draftId: Schema.String,
    requestId: Schema.String,
    userId: Schema.String,
    version: Schema.String,
  },
});

/**
 * The JSON record a bucket key of the R2 layout names.
 */
export type R2RecordKey = typeof R2RecordKeySchema.Type;

/**
 * The key of a user's sealed BFL key, capturing the user.
 */
const CREDENTIAL_KEY = /^users\/([^/]+)\/credential$/u;

/**
 * The key of a draft, capturing its owner.
 */
const DRAFT_KEY = /^users\/([^/]+)\/drafts\/[^/]+$/u;

/**
 * The key of a generation or group record, capturing its owner.
 */
const JOB_KEY = /^users\/([^/]+)\/jobs\/[^/]+\/[^/]+$/u;

/**
 * The key of a preview version's cached dimensions, capturing the owner, draft, request and version.
 */
const PREVIEW_DIMENSIONS_KEY = /^users\/([^/]+)\/previews\/([^/]+)\/([^/]+)\/(.+)\/info$/u;

/**
 * The owner a record key captures, if the key matches the pattern.
 */
const ownerOf = (pattern: RegExp, key: string) => {
  return Option.flatMap(String.match(pattern)(key), (match) => {
    return Array.get(match, 1);
  });
};

/**
 * The record of a preview version's cached dimensions a key names, if it names one.
 */
const previewDimensionsKey = (key: string) => {
  return String.match(PREVIEW_DIMENSIONS_KEY)(key).pipe(
    Option.flatMap((match) => {
      return Option.all([Array.get(match, 1), Array.get(match, 2), Array.get(match, 3), Array.get(match, 4)]);
    }),
    Option.map(([userId, draftId, requestId, version]) => {
      return R2RecordKeySchema.cases.PreviewDimensions.make({
        draftId,
        requestId,
        userId,
        version,
      });
    }),
  );
};

/**
 * The JSON record a bucket key of the R2 layout names, or none when the key holds image bytes.
 */
export const recordKeyOf = (key: string): Option.Option<R2RecordKey> => {
  return Option.firstSomeOf([
    Option.map(ownerOf(DRAFT_KEY, key), (userId) => {
      return R2RecordKeySchema.cases.Draft.make({
        userId,
      });
    }),
    Option.map(ownerOf(JOB_KEY, key), (userId) => {
      return R2RecordKeySchema.cases.Job.make({
        userId,
      });
    }),
    Option.map(ownerOf(CREDENTIAL_KEY, key), (userId) => {
      return R2RecordKeySchema.cases.Credential.make({
        userId,
      });
    }),
    previewDimensionsKey(key),
  ]);
};
