import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Array, Console, Effect, Layer, Path, Schema } from 'effect';
import { Digest } from 'effect/crypto';

import { coverageProblems } from './coverage-check.ts';
import { IssueStates } from './issue-states.ts';

/**
 * The coverage matrix leaves an inventory entry or edge case unproven, or is planned on an issue that has closed.
 */
class CoverageMatrixIncomplete extends Schema.TaggedError<
  CoverageMatrixIncomplete,
  {
    readonly brand: unique symbol;
  }
>()('CoverageMatrixIncomplete', {
  message: Schema.String,
}) {}

/**
 * Checks the package's coverage matrix with the issue states GitHub reports, and fails with every problem found.
 */
const checkCoverageMatrix = Effect.gen(function* () {
  const path = yield* Path.Path;
  const problems = yield* coverageProblems(path.join(import.meta.dirname, '..', '..'));

  if (Array.isReadonlyArrayEmpty(problems)) {
    return yield* Console.log('The coverage matrix gives every inventory entry and edge case a test, a waiver or an open issue.');
  }

  return yield* CoverageMatrixIncomplete.make({
    message: `The coverage matrix has ${problems.length} problems:\n${Array.join(problems, '\n')}`,
  });
});

NodeRuntime.runMain(Effect.provide(checkCoverageMatrix, Layer.provideMerge(IssueStates.layerNoDeps, Layer.merge(NodeServices.layer, Digest.layerWebCrypto))));
