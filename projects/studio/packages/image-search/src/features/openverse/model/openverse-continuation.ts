import { Schema } from 'effect';

/**
 * Where an Openverse search continues: the number of the next page of its results, which the next request asks for.
 */
export const OpenverseContinuationSchema = Schema.Struct({
  page: Schema.String.check(Schema.isPattern(/^[1-9][0-9]{0,3}$/u)),
});

/**
 * Where an Openverse search continues, as {@link OpenverseContinuationSchema} decodes it.
 */
export type OpenverseContinuation = typeof OpenverseContinuationSchema.Type;
