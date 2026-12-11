import { Schema } from 'effect';

import { CheckIdSchema } from '#src/features/check/model/check.ts';
import { CheckConstructorNameSchema } from '#src/features/config/model/workspace-checks-config.ts';

/**
 * An entry as a loaded configuration runs it, after `extend`: its Check's id and, for an entry that names a
 * constructor, the constructor and its options with their defaults; a Check written in code has neither.
 */
export const ConfiguredEntrySchema = Schema.Struct({
  id: CheckIdSchema,
  options: Schema.Unknown.annotate({
    description: 'The options of the entry as its constructor decodes them, every default applied, written as an entry would write them; absent for a Check written in code.',
  }).pipe(Schema.optionalKey),
  use: CheckConstructorNameSchema.annotate({
    description: 'The constructor that builds the Check; absent for a Check written in code.',
  }).pipe(Schema.optionalKey),
});

/**
 * An entry as a loaded configuration runs it.
 */
export type ConfiguredEntry = typeof ConfiguredEntrySchema.Type;
