import { Schema } from 'effect';

/**
 * Fields every Studio failure carries: a message fit for the user and, optionally, the underlying cause.
 */
export const FAILURE_FIELDS = {
  cause: Schema.optionalKey(Schema.Defect()),
  message: Schema.String,
};
