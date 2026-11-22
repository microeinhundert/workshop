import { type Data, Effect, Schema } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

import { COPIED_RECORD, type CopiedRecord } from '#src/app/r2-copy/model/record-copy.ts';
import { Composition } from '#src/features/drafts/model/composition.ts';
import { recordRow } from '#src/features/generations/api/generation-rows.ts';

/**
 * The provider of the sealed key the R2 layout kept, naming its row among the user's credentials as the credential
 * vault does.
 */
const CREDENTIAL_PROVIDER = 'bfl';

/**
 * A copied sealed key.
 */
type CopiedCredential = Data.TaggedEnum.Value<CopiedRecord, 'Credential'>;

/**
 * A copied draft.
 */
type CopiedDraft = Data.TaggedEnum.Value<CopiedRecord, 'Draft'>;

/**
 * A copied generation or group record.
 */
type CopiedJob = Data.TaggedEnum.Value<CopiedRecord, 'Job'>;

/**
 * The copied dimensions of a preview version.
 */
type CopiedPreviewDimensions = Data.TaggedEnum.Value<CopiedRecord, 'PreviewDimensions'>;

/**
 * Encodes a draft as the JSON text of its row.
 */
const encodeDraftBody = Schema.encodeEffect(Schema.fromJsonString(Composition));

/**
 * The row of a sealed key: its Base64 columns under the provider's name.
 */
const credentialRow = (sql: SqlClient, { data, iv, userId }: CopiedCredential) => {
  return Effect.succeed(
    sql`INSERT INTO credentials ${sql.insert({
      data,
      iv,
      provider: CREDENTIAL_PROVIDER,
      userId,
    })} ON CONFLICT DO NOTHING`,
  );
};

/**
 * The row of a draft: keyed by its id, with the draft encoded as its body.
 */
const draftRow = Effect.fnUntraced(function* (sql: SqlClient, { composition, userId }: CopiedDraft) {
  const body = yield* encodeDraftBody(composition);

  return sql`INSERT INTO drafts ${sql.insert({
    body,
    id: composition.id,
    userId,
  })} ON CONFLICT DO NOTHING`;
});

/**
 * The row of a generation or group record, with the columns its repository derives from it.
 */
const jobRow = Effect.fnUntraced(function* (sql: SqlClient, { record, userId }: CopiedJob) {
  const row = yield* recordRow(userId, record);

  return sql`INSERT INTO generations ${sql.insert(row)} ON CONFLICT DO NOTHING`;
});

/**
 * The row of a preview version's dimensions.
 */
const previewDimensionsRow = (sql: SqlClient, { dimensions, draftId, requestId, userId, version }: CopiedPreviewDimensions) => {
  return Effect.succeed(
    sql`INSERT INTO preview_dimensions ${sql.insert({
      ...dimensions,
      draftId,
      requestId,
      userId,
      version,
    })} ON CONFLICT DO NOTHING`,
  );
};

/**
 * The statement that inserts a copied record's row unless its key already has one: the copy never replaces a row, so
 * re-running it, or copying a record the Site has written meanwhile, changes nothing. Each row is the one its
 * repository writes.
 */
export const copiedRecordRow = (sql: SqlClient) => {
  return COPIED_RECORD.$match({
    Credential: (record) => {
      return credentialRow(sql, record);
    },
    Draft: (record) => {
      return draftRow(sql, record);
    },
    Job: (record) => {
      return jobRow(sql, record);
    },
    PreviewDimensions: (record) => {
      return previewDimensionsRow(sql, record);
    },
  });
};
