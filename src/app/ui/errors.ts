import { FAILURE_FIELDS, TaggedFailure } from '@/shared/model/domain-errors';

/**
 * A Studio browser component could not be resolved or loaded.
 */
export class StudioModuleError extends TaggedFailure<StudioModuleError>()('StudioModuleError', FAILURE_FIELDS) {}
