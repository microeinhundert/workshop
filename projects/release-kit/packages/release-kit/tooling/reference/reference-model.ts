import { type CommandReference, commandReferences } from '@microeinhundert/kit-foundation/command-reference';
import { Array, Effect, JsonSchema, Schema } from 'effect';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { ReleaseConfigSchema } from '#src/features/config/model/release-config.ts';

import { ReferenceRootMissing } from './reference-failures.ts';

/**
 * The configuration's Schema as one JSON Schema document, its definitions under `$defs`.
 */
const configurationSchema = () => {
  const document = Schema.toJsonSchemaDocument(ReleaseConfigSchema);

  return {
    $defs: document.definitions,
    $schema: JsonSchema.META_SCHEMA_URI_DRAFT_2020_12,
    ...document.schema,
  };
};

/**
 * The root command of the tree, which `commandReferences` lists first; `ReferenceRootMissing` where it lists none.
 */
export const rootCommand = (commands: readonly CommandReference[]) => {
  return Effect.fromOption(Array.head(commands), () => {
    return ReferenceRootMissing.make({
      message: 'The command tree listed no command, so the reference has no root command to read the global flags from.',
    });
  });
};

/**
 * Everything release-kit's docs generate their reference pages from, read from the code: every command of the
 * `effect/cli` tree with the global flags, and the JSON Schema of `release.config.ts`, from the Schema that decodes it.
 * Nothing in it is written by hand, so the pages cannot drift from the code. Help runs no command, so the services the
 * tree names (`REFERENCE_LAYER`) are never used.
 */
export const referenceModel = Effect.gen(function* () {
  const commands = yield* commandReferences(releaseKitCommand);
  const root = yield* rootCommand(commands);

  return {
    commands,
    configuration: configurationSchema(),
    globalFlags: root.globalFlags,
  };
});
