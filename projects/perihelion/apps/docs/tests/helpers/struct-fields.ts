import { requireStageFields } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Function } from 'effect';

/**
 * The fields of a command or an answer, read once for all the checks that ask for them: reading them walks its whole
 * schema, which takes most of the time of a check that reads them anew.
 */
export const requireFieldsOnce = Function.memoize(requireStageFields);
