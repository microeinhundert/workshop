import { Effect, Predicate, Schema } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { type Account, changed, query } from '#src/features/profiles/api/database.ts';
import { Profile } from '#src/features/profiles/model/profile.ts';
import { type DeleteProfile, type Quote, quote, ReadProfile, type SaveProfile } from '#src/features/profiles/model/requests.ts';

/**
 * The listing deliberately omits private appearance and wardrobe details.
 */
const summaries = Schema.decodeUnknownEffect(
  Schema.Struct({
    results: Schema.Array(
      Schema.Struct({
        id: ReadProfile.fields.id,
        name: Schema.String,
        revision: Schema.String,
      }),
    ),
  }),
);

/**
 * Validate stored JSON before returning it to the caller.
 */
const stored = Schema.decodeUnknownEffect(
  Schema.NullOr(
    Schema.Struct({
      document: Schema.fromJsonString(Profile),
      revision: Schema.String,
    }),
  ),
);

/**
 * Only encode validated complete replacements.
 */
const encode = Schema.encodeEffect(Schema.fromJsonString(Profile));

/**
 * The same response covers absent profiles and other users' profiles.
 */
const MISSING = {
  error: 'Profile unavailable. List profiles first.',
};

/**
 * The caller must merge its changes against the latest version.
 */
const CONFLICT = {
  error: 'Profile changed. Read the latest revision and confirm again.',
};

/**
 * All profiles belonging to the caller, ordered for selection.
 */
export const listProfiles = Effect.fn('Profiles.listProfiles')(function* (account: Account) {
  const rows = yield* query(account, 'all', ["SELECT id, json_extract(document,'$.name') AS name, revision FROM profiles WHERE owner=? ORDER BY name"]);
  const { results } = yield* summaries(rows);

  return {
    profiles: results,
  };
});

/**
 * A read and quote use the same validated snapshot.
 */
const load = Effect.fnUntraced(function* (account: Account, id: typeof ReadProfile.fields.id.Type) {
  const row = yield* query(account, 'first', ['SELECT revision, document FROM profiles WHERE owner=? AND id=?', id]);

  return yield* stored(row);
});

/**
 * Retrieve the version required by the next write.
 */
export const readProfile = Effect.fn('Profiles.readProfile')(function* (account: Account, { id }: typeof ReadProfile.Type) {
  const row = yield* load(account, id);

  if (Predicate.isNull(row)) {
    return MISSING;
  }

  return {
    id,
    profile: row.document,
    revision: row.revision,
  };
});

/**
 * Check cost against the stored cap without reserving or spending credits.
 */
export const quoteProfile = Effect.fn('Profiles.quoteProfile')(function* (account: Account, request: typeof Quote.Type) {
  const row = yield* load(account, request.id);

  if (Predicate.isNull(row)) {
    return MISSING;
  }

  return quote(row.document.credits, request);
});

/**
 * A new profile must have an unused key. Updates match the previous revision.
 */
const write = (account: Account, request: typeof SaveProfile.Type, next: { readonly document: string; readonly revision: string }) => {
  if (request.revision !== 'new') {
    return changed(account, 'UPDATE profiles SET revision=?2,document=?3 WHERE owner=?1 AND id=?4 AND revision=?5', next.revision, next.document, request.id, request.revision);
  }

  return changed(account, 'INSERT OR IGNORE INTO profiles (owner,id,revision,document) VALUES (?,?,?,?)', request.id, next.revision, next.document);
};

/**
 * Compare and write in a single statement so concurrent edits cannot overwrite one another.
 */
export const saveProfile = Effect.fn('Profiles.saveProfile')(function* (account: Account, request: typeof SaveProfile.Type) {
  const document = yield* encode(request.profile);

  if (document.length > 75_000) {
    return {
      error: 'Keep the profile under 75000 characters.',
    };
  }

  const secureRandom = yield* SecureRandom.SecureRandom;
  const revision = yield* secureRandom.uuidV4();

  const saved = yield* write(account, request, {
    document,
    revision,
  });

  if (!saved) {
    return CONFLICT;
  }

  return {
    id: request.id,
    revision,
  };
});

/**
 * Require the same owner and the exact revision the caller confirmed.
 */
export const deleteProfile = Effect.fn('Profiles.deleteProfile')(function* (account: Account, request: typeof DeleteProfile.Type) {
  const deleted = yield* changed(account, 'DELETE FROM profiles WHERE owner=? AND id=? AND revision=?', request.id, request.revision);

  if (!deleted) {
    return CONFLICT;
  }

  return {
    deleted: true,
  };
});
