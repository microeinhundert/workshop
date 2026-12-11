import type { CheckConstructor } from '@microeinhundert/workspace-checks';
import { Effect, type Schema } from 'effect';

/**
 * The Check a constructor builds from written options, its defaults where none are given, under the constructor's
 * name: as an entry of a configuration would build it.
 */
export const builtCheck = (constructor: CheckConstructor, options: Schema.Json = {}) => {
  return Effect.fromResult(constructor.requireCheck(options));
};
