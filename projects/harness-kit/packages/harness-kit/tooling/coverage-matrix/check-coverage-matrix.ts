import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { packageRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Console, Effect, Layer } from 'effect';
import { Digest } from 'effect/crypto';

import { coverageProblems } from './coverage-check.ts';
import { CoverageMatrixIncomplete } from './coverage-matrix-failures.ts';
import { IssueStates } from './issue-states.ts';

/**
 * Checks the package's coverage matrix with the issue states GitHub reports, and fails with every problem found.
 */
const checkCoverageMatrix = Effect.gen(function* () {
  const root = yield* packageRoot(import.meta.dirname);
  const problems = yield* coverageProblems(root);

  if (Array.isReadonlyArrayEmpty(problems)) {
    return yield* Console.log('The coverage matrix gives every inventory entry and edge case a test, a waiver or an open issue.');
  }

  return yield* CoverageMatrixIncomplete.make({
    message: `The coverage matrix has ${problems.length} problems:\n${Array.join(problems, '\n')}`,
  });
});

NodeRuntime.runMain(Effect.provide(checkCoverageMatrix, Layer.provideMerge(IssueStates.layerNoDeps, Layer.merge(NodeServices.layer, Digest.layerWebCrypto))));
