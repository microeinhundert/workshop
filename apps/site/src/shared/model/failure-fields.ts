import { ServerOnlyCause } from '@studio/image-search/shared/model/failure-cause.ts';
import { Schema } from 'effect';

/**
 * Fields every Studio failure carries: a message fit for the user and, optionally, the underlying cause, which
 * `ServerOnlyCause` keeps for server diagnostics only (`@studio/image-search`, whose failures share it).
 */
export const FAILURE_FIELDS = {
  cause: ServerOnlyCause,
  message: Schema.String,
};
