import { Schema } from 'effect';

import { ReferenceFlagSchema } from '#src/shared/model/command-line-flag.ts';

/**
 * A positional argument of a command, as its help shows it.
 */
const ReferenceArgumentSchema = Schema.Struct({
  description: Schema.String,
  name: Schema.String,
  required: Schema.Boolean,
  type: Schema.String,
  variadic: Schema.Boolean,
});

/**
 * A command of a kit's command line: its words from the kit's name on, what it does, how it is called, its arguments,
 * its flags (its own, then those a command above it shares with it), and the names of its subcommands.
 */
export const ReferenceCommandSchema = Schema.Struct({
  arguments: Schema.Array(ReferenceArgumentSchema),
  description: Schema.String,
  flags: Schema.Array(ReferenceFlagSchema),
  path: Schema.String.pipe(Schema.Array),
  subcommands: Schema.String.pipe(Schema.Array),
  usage: Schema.String,
});

/**
 * A command of a kit's command line.
 */
export type ReferenceCommand = typeof ReferenceCommandSchema.Type;

/**
 * A kit's command line as its reference holds it (`commandReferences` of `@microeinhundert/kit-foundation`, written as
 * JSON by the kit): every command, the root's first, and the global flags every command takes.
 */
const CommandLineReferenceSchema = Schema.Struct({
  commands: Schema.Array(ReferenceCommandSchema),
  globalFlags: Schema.Array(ReferenceFlagSchema),
});

/**
 * A kit's command line.
 */
export type CommandLineReference = typeof CommandLineReferenceSchema.Type;

/**
 * Reads a kit's command line from its reference.
 */
export const decodeCommandLineReference = Schema.decodeUnknownEffect(CommandLineReferenceSchema);
