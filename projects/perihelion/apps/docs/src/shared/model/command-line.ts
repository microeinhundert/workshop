import { ReferenceCommandSchema, ReferenceFlagSchema } from '@microeinhundert/docs/generators';
import { Schema } from 'effect';

/**
 * The commands of `unreal:remote` as the stage's `tooling/reference/print-reference.ts` prints them, the root's first,
 * and the global flags each takes. The docs generate their command-line page from them and hold the guides to them.
 */
const CommandLineSchema = Schema.Struct({
  commands: Schema.Array(ReferenceCommandSchema),
  globalFlags: Schema.Array(ReferenceFlagSchema),
});

/**
 * The commands of `unreal:remote`.
 */
export type CommandLine = typeof CommandLineSchema.Type;

/**
 * Reads the commands from the text the stage's printer prints.
 */
export const decodeCommandLine = Schema.decodeEffect(Schema.fromJsonString(CommandLineSchema));
