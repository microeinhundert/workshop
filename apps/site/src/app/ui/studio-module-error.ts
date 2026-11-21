import { FAILURE_FIELDS } from '@studio/shared/model/failure-fields.ts';
import { Schema } from 'effect';

/**
 * A Studio browser component could not be resolved or loaded.
 */
export class StudioModuleError extends Schema.TaggedError<StudioModuleError, { readonly brand: unique symbol }>()('StudioModuleError', FAILURE_FIELDS) {}
