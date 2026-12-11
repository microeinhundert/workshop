import { ReferenceCommandSchema, ReferenceFlagSchema } from '@microeinhundert/docs/shared/model/command-line-reference.ts';
import { Schema } from 'effect';

/**
 * A built-in constructor as the reference holds it: the name an entry's `use` gives it, the JSON Schema of its options,
 * and the options an entry that writes none gets, as an entry would write them.
 */
const ReferenceCheckSchema = Schema.Struct({
  defaults: Schema.NullOr(Schema.Json),
  name: Schema.String,
  options: Schema.Json,
});

/**
 * A built-in constructor of the reference.
 */
export type ReferenceCheck = typeof ReferenceCheckSchema.Type;

/**
 * An exit code of the command line and when the process ends with it.
 */
const ReferenceExitCodeSchema = Schema.Struct({
  code: Schema.Int,
  meaning: Schema.String,
});

/**
 * The reference workspace-checks' `tooling/reference/print-reference.ts` prints, read from its code: every command of
 * the command line with the global flags and the exit codes, the JSON Schema of `workspace-checks.config.ts`, and every
 * built-in constructor with its options. The docs generate their reference pages from it and hold the guides to it.
 */
export const WorkspaceChecksReferenceSchema = Schema.Struct({
  checks: Schema.Array(ReferenceCheckSchema),
  commands: Schema.Array(ReferenceCommandSchema),
  configuration: Schema.Json,
  exitCodes: Schema.Array(ReferenceExitCodeSchema),
  globalFlags: Schema.Array(ReferenceFlagSchema),
});

/**
 * The reference the docs' reference pages are generated from.
 */
export type WorkspaceChecksReference = typeof WorkspaceChecksReferenceSchema.Type;

/**
 * Reads the reference from the text workspace-checks' tooling prints.
 */
export const decodeWorkspaceChecksReference = Schema.decodeEffect(Schema.fromJsonString(WorkspaceChecksReferenceSchema));
