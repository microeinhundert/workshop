import { Schema } from 'effect';

import { FAILURE_FIELDS } from '@/shared/model/failure-fields';

/**
 * A Studio browser component could not be resolved or loaded.
 */
export class StudioModuleError extends Schema.TaggedError<StudioModuleError, { readonly brand: unique symbol }>()('StudioModuleError', FAILURE_FIELDS) {}
