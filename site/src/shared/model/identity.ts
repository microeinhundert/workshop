import { Effect, flow, Result, Schema, Struct } from 'effect';
import type { SecureRandom } from 'effect/crypto';

import { ValidationError } from '@/shared/model/domain-errors';

/**
 * Short URL-safe identifier: 1 to 80 letters, digits, underscores or hyphens.
 * Identifiers become R2 key segments and URL path parameters, so nothing else is allowed.
 */
const IDENTIFIER_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/u;

/**
 * A validated identifier of a user, draft, generation or image.
 */
export const IdentifierSchema = Schema.String.check(Schema.isPattern(IDENTIFIER_PATTERN)).pipe(Schema.brand('Identifier'));

/**
 * A validated identifier of a user, draft, generation or image.
 */
export type Identifier = typeof IdentifierSchema.Type;

/**
 * A fresh random identifier for a new draft, generation or image: a UUIDv4 from the secure random source.
 */
export const newIdentifier = (random: SecureRandom.SecureRandom['Service']) => {
  return Effect.map(random.uuidV4(), (uuid) => {
    return IdentifierSchema.make(uuid);
  });
};

/**
 * The failure for untrusted text that is not an identifier.
 */
const invalidIdentifier = () => {
  return ValidationError.make({ message: 'Invalid identifier' });
};

/**
 * Accepts a short URL-safe identifier.
 */
export const requireIdentifier: (value: string) => Result.Result<Identifier, ValidationError> = flow(Schema.decodeResult(IdentifierSchema), Result.mapError(invalidIdentifier));

/**
 * Identifies one generation request within a draft by the ids of both.
 */
export const GenerationRefSchema = Schema.Struct({ draftId: IdentifierSchema, requestId: IdentifierSchema });

/**
 * Identifies one generation request within a draft by the ids of both.
 */
export type GenerationRef = typeof GenerationRefSchema.Type;

/**
 * The snake_case wire names of a generation reference's ids.
 */
export const GENERATION_REF_WIRE_KEYS = { draftId: 'draft_id', requestId: 'request_id' } as const;

/**
 * A schema whose value carries a generation reference, with the reference's ids under their snake_case wire names: the
 * records, inputs and views that name a generation encode its ids this one way.
 */
export const withWireRef = <Carrier extends Schema.Top & { readonly fields: Schema.Struct.Fields & typeof GenerationRefSchema.fields }>(schema: Carrier) => {
  return schema.pipe(Schema.encodeKeys(GENERATION_REF_WIRE_KEYS));
};

/**
 * A generation reference in the snake_case wire form of tool inputs, RPC payloads, API responses and stored records.
 */
export const GenerationRefWire = withWireRef(GenerationRefSchema);

/**
 * The input of a call that addresses one generation or group and adds its own fields: it decodes straight into a
 * generation reference carrying those fields, with the ids in their snake_case wire form.
 */
export const addressedInput = <const Fields extends Schema.Struct.Fields>(fields: Fields) => {
  return withWireRef(GenerationRefSchema.mapFields(Struct.assign(fields)));
};

/**
 * The ids of a generation reference, which records and views carrying one pick it by.
 */
export const GENERATION_REF_KEYS = Struct.keys(GenerationRefSchema.fields);

/**
 * Decodes untrusted draft and request ids into a generation reference, failing with a validation error unless both
 * are identifiers.
 */
export const requireGenerationRef: (ids: typeof GenerationRefSchema.Encoded) => Result.Result<GenerationRef, ValidationError> = flow(Schema.decodeResult(GenerationRefSchema), Result.mapError(invalidIdentifier));
