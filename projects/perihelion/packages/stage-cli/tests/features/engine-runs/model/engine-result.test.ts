import { describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';

import { type EngineResult, requireCleanRun } from '#src/features/engine-runs/model/engine-result.ts';
import { EngineRunUnclean } from '#src/features/engine-runs/model/engine-run-failures.ts';

/**
 * The result of a run the engine calls ok, with nothing logged as an error.
 */
const CLEAN: EngineResult = {
  fallbacks: {},
  log: {
    errors: 0,
    errorsByCategory: {},
    firstErrors: [],
  },
  reason: 'ok',
};

describe('Engine result', () => {
  it('requireCleanRun passes a run the engine calls ok that logged no error', () => {
    assertSuccess(requireCleanRun('The Generator', CLEAN), undefined);
  });

  it('requireCleanRun fails with EngineRunUnclean, naming the errors by category and the first, where an ok run logged one', () => {
    const result: EngineResult = {
      ...CLEAN,
      log: {
        errors: 3,
        errorsByCategory: {
          LogGeometry: 2,
          LogPerihelionGenerate: 1,
        },
        firstErrors: ['LogPerihelionGenerate: The Generator failed: The engine could not save /Game/Generated/Materials/Surface.', 'LogGeometry: The mesh has no triangles.'],
      },
    };

    assertFailure(
      requireCleanRun('The Generator', result),
      EngineRunUnclean.make({
        message:
          'The Generator logged 3 errors (LogGeometry 2, LogPerihelionGenerate 1), though it ended with 0: LogPerihelionGenerate: The Generator failed: The engine could not save /Game/Generated/Materials/Surface.; LogGeometry: The mesh has no triangles.',
      }),
    );
  });

  it('requireCleanRun fails with EngineRunUnclean, naming the reason, where the engine does not call the run ok', () => {
    assertFailure(
      requireCleanRun('The Generator', {
        ...CLEAN,
        reason: 'exit_request',
      }),
      EngineRunUnclean.make({
        message: 'The Generator did not end ok but with exit_request, though it ended with 0.',
      }),
    );
  });
});
