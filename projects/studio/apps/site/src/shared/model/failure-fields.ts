import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * Fields every Studio failure carries: a message fit for the user and, optionally, the underlying cause, which
 * `ServerOnlyCause` keeps for server diagnostics only (`@microeinhundert/effect-kit`, whose codec the finder's and
 * `@microeinhundert/studio-ui`'s failures share).
 */
export const FAILURE_FIELDS = {
  cause: ServerOnlyCause,
  message: Schema.String,
};
