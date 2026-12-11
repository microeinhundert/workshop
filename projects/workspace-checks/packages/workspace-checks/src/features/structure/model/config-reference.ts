import { Array, Function, Option } from 'effect';

import type { CheckContext } from '#src/features/check/model/check.ts';

/**
 * The configuration file a fix that changes the configuration points at: the extending file of the run's `extend`
 * chain, or the configuration in general for a Check run on its own.
 */
export const configReference = (context: Pick<CheckContext, 'configFiles'>): string => {
  return Option.getOrElse(Array.head(context.configFiles), Function.constant('the workspace-checks configuration'));
};
