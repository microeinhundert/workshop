import { Schema } from 'effect';

import { AttachmentError } from '#src/shared/model/attachment-failures.ts';
import { BflError } from '#src/shared/model/bfl-failures.ts';
import { FAILURE_FIELDS } from '#src/shared/model/failure-fields.ts';
import { SnapshotDownloadConfigurationError, SnapshotDownloadFailedError, SnapshotDownloadRefusedError } from '#src/shared/model/snapshot-download-failures.ts';
import { SnapshotSearchError } from '#src/shared/model/snapshot-search-failures.ts';

/**
 * Input that breaks a domain rule, such as a malformed identifier or an over-long prompt.
 */
export class ValidationError extends Schema.TaggedError<
  ValidationError,
  {
    readonly brand: unique symbol;
  }
>()('ValidationError', FAILURE_FIELDS) {}

/**
 * A draft lacks an image the requested operation needs.
 */
export class MissingReferenceError extends Schema.TaggedError<
  MissingReferenceError,
  {
    readonly brand: unique symbol;
  }
>()('MissingReferenceError', FAILURE_FIELDS) {}

/**
 * A generation has not finished, so its result cannot be used yet.
 */
export class GenerationNotReadyError extends Schema.TaggedError<
  GenerationNotReadyError,
  {
    readonly brand: unique symbol;
  }
>()('GenerationNotReadyError', FAILURE_FIELDS) {}

/**
 * A Walk through and verify composition already spent its paid correction budget.
 */
export class CorrectionBudgetSpentError extends Schema.TaggedError<
  CorrectionBudgetSpentError,
  {
    readonly brand: unique symbol;
  }
>()('CorrectionBudgetSpentError', FAILURE_FIELDS) {}

/**
 * A requested draft, generation or image does not exist for this user.
 */
export class NotFoundError extends Schema.TaggedError<
  NotFoundError,
  {
    readonly brand: unique symbol;
  }
>()('NotFoundError', FAILURE_FIELDS) {}

/**
 * The operation needs a connected image provider credential.
 */
export class ConnectionRequiredError extends Schema.TaggedError<
  ConnectionRequiredError,
  {
    readonly brand: unique symbol;
  }
>()('ConnectionRequiredError', FAILURE_FIELDS) {}

/**
 * A generation exists but its result is not stored.
 */
export class ResultUnavailableError extends Schema.TaggedError<
  ResultUnavailableError,
  {
    readonly brand: unique symbol;
  }
>()('ResultUnavailableError', FAILURE_FIELDS) {}

/**
 * A preview rendition could not be produced.
 */
export class PreviewUnavailableError extends Schema.TaggedError<
  PreviewUnavailableError,
  {
    readonly brand: unique symbol;
  }
>()('PreviewUnavailableError', FAILURE_FIELDS) {}

/**
 * A conditional write lost against a concurrent change.
 */
export class StorageConflictError extends Schema.TaggedError<
  StorageConflictError,
  {
    readonly brand: unique symbol;
  }
>()('StorageConflictError', FAILURE_FIELDS) {}

/**
 * The credential encryption key is missing or unusable.
 */
export class CredentialConfigurationError extends Schema.TaggedError<
  CredentialConfigurationError,
  {
    readonly brand: unique symbol;
  }
>()('CredentialConfigurationError', FAILURE_FIELDS) {}

/**
 * The migration token is configured but unusable, such as one with surrounding whitespace.
 */
export class MigrationConfigurationError extends Schema.TaggedError<
  MigrationConfigurationError,
  {
    readonly brand: unique symbol;
  }
>()('MigrationConfigurationError', FAILURE_FIELDS) {}

/**
 * The database schema is behind the code: Studio serves no user data until the pending migrations are applied.
 */
export class SchemaUpdatingError extends Schema.TaggedError<
  SchemaUpdatingError,
  {
    readonly brand: unique symbol;
  }
>()('SchemaUpdatingError', FAILURE_FIELDS) {}

/**
 * A foreign operation failed in a way Studio does not classify further.
 */
export class OperationError extends Schema.TaggedError<
  OperationError,
  {
    readonly brand: unique symbol;
  }
>()('OperationError', FAILURE_FIELDS) {}

/**
 * Every failure Studio classifies; anything else crossing a foreign boundary becomes an OperationError.
 */
export const StudioFailureSchema = Schema.Union([
  AttachmentError,
  BflError,
  ConnectionRequiredError,
  CorrectionBudgetSpentError,
  CredentialConfigurationError,
  GenerationNotReadyError,
  MigrationConfigurationError,
  MissingReferenceError,
  NotFoundError,
  OperationError,
  PreviewUnavailableError,
  ResultUnavailableError,
  SchemaUpdatingError,
  SnapshotDownloadConfigurationError,
  SnapshotDownloadFailedError,
  SnapshotDownloadRefusedError,
  SnapshotSearchError,
  StorageConflictError,
  ValidationError,
]).pipe(Schema.toTaggedUnion('_tag'));

/**
 * Every failure Studio classifies.
 */
export type StudioFailure = typeof StudioFailureSchema.Type;
