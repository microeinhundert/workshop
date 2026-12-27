import type { CheckConstructor } from '@microeinhundert/workspace-checks';
import { type FileTree, runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * The new Violations of the Check a constructor builds with its defaults, over the repository of the given files.
 */
export const newViolations = Effect.fn('newViolations')(function* (constructor: CheckConstructor, files: FileTree) {
  const root = yield* temporaryRepository(files);
  const check = yield* builtCheck(constructor);
  const run = yield* runCheck(check, root);

  return run.newViolations;
});
