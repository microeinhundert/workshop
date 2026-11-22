import { Schema, Struct } from 'effect';

import { COMPOSITION_FIELDS } from '#src/features/drafts/model/composition-fields.ts';
import { GenerationInputSchema } from '#src/features/drafts/model/generation-input.ts';
import { ResolutionSchema } from '#src/features/drafts/model/resolution.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { GroupCountsSchema } from '#src/features/generations/model/group-counts.ts';
import { GroupStatusSchema } from '#src/features/generations/model/group-status.ts';
import { GenerationRefSchema, IdentifierSchema } from '#src/shared/model/identifiers.ts';

/**
 * The free-form styling choices of a draft or generation input in the R2 layout, keyed by option name; the
 * questionnaire kept its confirmed stages under `workflow`.
 */
export const LegacyChoicesSchema = Schema.JsonObject;

/**
 * The free-form styling choices of a draft or generation input in the R2 layout.
 */
export type LegacyChoices = typeof LegacyChoicesSchema.Type;

/**
 * A draft as the R2 layout stored it under `users/<user>/drafts/<draft>`: today's draft fields with free-form
 * `choices` in place of the typed `answers`.
 */
export const LegacyDraftSchema = Schema.Struct({
  ...Struct.omit(COMPOSITION_FIELDS, ['answers']),
  choices: LegacyChoicesSchema,
});

/**
 * A draft as the R2 layout stored it.
 */
export type LegacyDraft = typeof LegacyDraftSchema.Type;

/**
 * The saved input of a generation in the R2 layout: today's input fields with free-form `choices` in place of the
 * typed `answers`.
 */
export const LegacyGenerationInputSchema = Schema.Struct({
  ...Struct.omit(GenerationInputSchema.fields, ['answers']),
  choices: LegacyChoicesSchema,
});

/**
 * The saved input of a generation in the R2 layout.
 */
export type LegacyGenerationInput = typeof LegacyGenerationInputSchema.Type;

/**
 * An individual generation, or its tombstone, as the R2 layout stored it under `users/<user>/jobs/<draft>/<request>`:
 * a member of a bulk group named the group in `batchId` and its one-based position in `batchIndex`, and a favorite,
 * a group column or a repeat did not exist yet.
 */
export const LegacyGenerationSchema = Schema.Struct({
  ...Struct.omit(Generation.fields, ['favoritedAt', 'groupId', 'input', 'origin', 'repeatOf']),
  batchId: Schema.optionalKey(IdentifierSchema),
  batchIndex: Schema.optionalKey(Schema.Int),
  input: Schema.optionalKey(LegacyGenerationInputSchema),
});

/**
 * An individual generation, or its tombstone, as the R2 layout stored it.
 */
export type LegacyGeneration = typeof LegacyGenerationSchema.Type;

/**
 * The statuses a bulk group could show, `Queued` while members waited to be submitted.
 */
const LegacyGroupStatusSchema = Schema.Literals([...GroupStatusSchema.literals, 'Queued']);

/**
 * The status counts of a bulk group's last projection, which counted members not submitted yet as queued.
 */
const LegacyGroupCountsSchema = GroupCountsSchema.mapFields(
  Struct.assign({
    queued: Schema.Int,
  }),
);

/**
 * A bulk group, or its tombstone, as the R2 layout stored it under `users/<user>/jobs/<draft>/<request>`: a fixed,
 * ordered list of member request ids and the last projection of their statuses.
 */
export const LegacyGroupSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  created: Schema.DateTimeUtcFromString,
  deletedAt: Schema.optionalKey(Schema.DateTimeUtcFromString),
  input: Schema.optionalKey(LegacyDraftSchema),
  kind: Schema.Literal('bulk'),
  members: Schema.Array(IdentifierSchema),
  projection: Schema.optionalKey(
    Schema.Struct({
      counts: LegacyGroupCountsSchema,
      coverRequestId: Schema.OptionFromOptionalKey(Schema.String),
      status: LegacyGroupStatusSchema,
    }),
  ),
  resolution: ResolutionSchema,
  status: LegacyGroupStatusSchema,
  submittedPrompt: Schema.optionalKey(Schema.String),
});

/**
 * A bulk group, or its tombstone, as the R2 layout stored it.
 */
export type LegacyGroup = typeof LegacyGroupSchema.Type;

/**
 * The sealed BFL key as the R2 layout stored it under `users/<user>/credential`: the AES-GCM ciphertext and IV as
 * Base64 text, sealed for that user, so it moves to the user's credentials row unchanged.
 */
export const LegacyCredentialSchema = Schema.Struct({
  data: Schema.String,
  iv: Schema.String,
});
