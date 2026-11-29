import { pipe, String } from 'effect';

import { bannedMembersRule } from '../../shared/lib/banned-members.ts';

/**
 * The ending of a module's file name that marks it as the module of its concern's failures.
 */
const FAILURE_MODULE_SUFFIX = '-failures.ts';

/**
 * Whether a file is a failures module, by its name.
 */
const isFailureModule = (filename: string) => {
  return pipe(filename, String.endsWith(FAILURE_MODULE_SUFFIX));
};

/**
 * Reports an Effect error class (`Schema.TaggedError`, `Schema.Error`, `Data.TaggedError`, `Data.Error`) defined
 * outside a module whose name ends in `-failures.ts`, so a reader finds a concern's failures in one named place.
 */
export const failureModuleName = bannedMembersRule({
  allowsFile: isFailureModule,
  description: 'Require every Effect error class to be defined in a module named `<concern>-failures.ts`.',
  members: ['Data.Error', 'Data.TaggedError', 'Schema.Error', 'Schema.TaggedError'],
  message: 'Define error classes only in a module named for its failures, `<concern>-failures.ts` (`studio-failures.ts`, `snapshot-failures.ts`): move this class there, beside the failures of the same concern.',
  messageId: 'errorClassOutsideFailureModule',
});
