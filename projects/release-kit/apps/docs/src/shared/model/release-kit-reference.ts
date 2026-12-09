import { ReferenceCommandSchema, ReferenceFlagSchema } from '@microeinhundert/docs/shared/model/command-line-reference.ts';
import { Schema } from 'effect';

/**
 * The reference release-kit's `tooling/reference/print-reference.ts` prints, read from its code: every command of the
 * command line with the global flags, and the JSON Schema of `release.config.ts`. The docs generate their reference
 * pages from it and hold the guides to it.
 */
export const ReleaseKitReferenceSchema = Schema.Struct({
  commands: Schema.Array(ReferenceCommandSchema),
  configuration: Schema.Json,
  globalFlags: Schema.Array(ReferenceFlagSchema),
});

/**
 * The reference the docs' reference pages are generated from.
 */
export type ReleaseKitReference = typeof ReleaseKitReferenceSchema.Type;

/**
 * Reads the reference from the text release-kit's tooling prints.
 */
export const decodeReleaseKitReference = Schema.decodeEffect(Schema.fromJsonString(ReleaseKitReferenceSchema));
