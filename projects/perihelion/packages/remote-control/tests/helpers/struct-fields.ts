import { Function } from 'effect';

import { requireStageFields } from '#src/shared/model/reference/stage-fields.ts';

/**
 * The fields of a command or an answer, read once for all the tests of a file that ask for them: reading them walks
 * its whole schema, which takes most of the time of a test that reads them anew.
 */
export const requireFieldsOnce = Function.memoize(requireStageFields);
