import { Effect, flow, Result, Schema, Struct } from 'effect';
import type { SecureRandom } from 'effect/crypto';

import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Short URL-safe identifier: 1 to 80 letters, digits, underscores or hyphens.
 * Identifiers become R2 key segments and URL path parameters, so nothing else is allowed.
 */
const IDENTIFIER_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/u;

/**
 * Text matching the identifier pattern, which every id kind brands as its own.
 */
const IdentifierBase = Schema.String.check(Schema.isPattern(IDENTIFIER_PATTERN));

/**
 * The validated id of a signed-in user, which namespaces the user's storage.
 */
export const UserIdSchema = /* @__PURE__ */ IdentifierBase.pipe(Schema.brand('UserId'));

/**
 * The validated id of a signed-in user, which namespaces the user's storage.
 */
export type UserId = typeof UserIdSchema.Type;

/**
 * The validated id of a draft.
 */
export const DraftIdSchema = /* @__PURE__ */ IdentifierBase.pipe(Schema.brand('DraftId'));

/**
 * The validated id of a draft.
 */
export type DraftId = typeof DraftIdSchema.Type;

/**
 * The validated id of a generation request within its draft; a group is addressed by the request id that started it.
 */
export const RequestIdSchema = /* @__PURE__ */ IdentifierBase.pipe(Schema.brand('RequestId'));

/**
 * The validated id of a generation request within its draft; a group is addressed by the request id that started it.
 */
export type RequestId = typeof RequestIdSchema.Type;

/**
 * The validated id of an uploaded reference image.
 */
export const ImageIdSchema = /* @__PURE__ */ IdentifierBase.pipe(Schema.brand('ImageId'));

/**
 * The validated id of an uploaded reference image.
 */
export type ImageId = typeof ImageIdSchema.Type;

/**
 * The validated id of a snapshot collection, which the browser mints so that creating it twice is one collection.
 */
export const SnapshotCollectionIdSchema = /* @__PURE__ */ IdentifierBase.pipe(Schema.brand('SnapshotCollectionId'));

/**
 * The validated id of a snapshot collection.
 */
export type SnapshotCollectionId = typeof SnapshotCollectionIdSchema.Type;

/**
 * The id an unexpected failure is reported under, which its error response carries in the body and the
 * `x-request-id` header.
 */
export const FailureReportIdSchema = /* @__PURE__ */ IdentifierBase.pipe(Schema.brand('FailureReportId'));

/**
 * The id an unexpected failure is reported under, which its error response carries in the body and the
 * `x-request-id` header.
 */
export type FailureReportId = typeof FailureReportIdSchema.Type;

/**
 * The id schema a fresh id is made by: any id kind's schema.
 */
export interface IdMaker<Id> {
  readonly make: (uuid: string) => Id;
}

/**
 * A fresh random id of the kind its schema brands, for a new draft, generation, image or failure report: a UUIDv4 from
 * the secure random source.
 */
export const newId = <Id>(schema: IdMaker<Id>, random: SecureRandom.SecureRandom['Service']) => {
  return Effect.map(random.uuidV4(), (uuid) => {
    return schema.make(uuid);
  });
};

/**
 * The failure for untrusted text that is not an identifier.
 */
export const invalidIdentifier = () => {
  return ValidationError.make({
    message: 'Invalid identifier',
  });
};

/**
 * Accepts the untrusted id of a signed-in user.
 */
export const requireUserId: (value: string) => Result.Result<UserId, ValidationError> = flow(/* @__PURE__ */ Schema.decodeResult(UserIdSchema), /* @__PURE__ */ Result.mapError(invalidIdentifier));

/**
 * Identifies one generation request within a draft by the ids of both.
 */
export const GenerationRefSchema = Schema.Struct({
  draftId: DraftIdSchema,
  requestId: RequestIdSchema,
}).annotate({
  identifier: 'GenerationRef',
});

/**
 * Identifies one generation request within a draft by the ids of both.
 */
export type GenerationRef = typeof GenerationRefSchema.Type;

/**
 * The input of a call that addresses one generation or group and adds its own fields: it decodes straight into a
 * generation reference carrying those fields.
 */
export const addressedInput = <const Fields extends Schema.Struct.Fields>(fields: Fields) => {
  return GenerationRefSchema.mapFields(Struct.assign(fields));
};

/**
 * The ids of a generation reference, which records and views carrying one pick it by.
 */
export const GENERATION_REF_KEYS = Struct.keys(GenerationRefSchema.fields);

/**
 * Decodes untrusted draft and request ids into a generation reference, failing with a validation error unless both
 * are identifiers.
 */
export const requireGenerationRef: (ids: typeof GenerationRefSchema.Encoded) => Result.Result<GenerationRef, ValidationError> = flow(/* @__PURE__ */ Schema.decodeResult(GenerationRefSchema), /* @__PURE__ */ Result.mapError(invalidIdentifier));
