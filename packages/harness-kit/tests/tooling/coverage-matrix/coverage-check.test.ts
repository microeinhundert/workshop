import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Layer, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { coverageProblems } from '#tooling/coverage-matrix/coverage-check.ts';
import { type IssueState, IssueStates } from '#tooling/coverage-matrix/issue-states.ts';

/**
 * The package root, three folders above this file's folder.
 */
const PACKAGE_ROOT = ['..', '..', '..'];

/**
 * A source of issue states that reads none from the network: the given issues are closed, every other one is open.
 */
const fixedIssueStates = (closed: readonly number[]) => {
  return IssueStates.of({
    stateOf: (issue) => {
      const state: IssueState = Array.contains(closed, issue) ? 'closed' : 'open';

      return Effect.succeed(state);
    },
  });
};

/**
 * The problems of this package's coverage matrix, with the given issues closed.
 */
const problemsWithClosed = Effect.fn('problemsWithClosed')(function* (closed: readonly number[]) {
  const path = yield* Path.Path;

  return yield* Effect.provideService(coverageProblems(path.join(import.meta.dirname, ...PACKAGE_ROOT)), IssueStates, fixedIssueStates(closed));
});

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('Coverage check', (it) => {
  it.effect('give every inventory entry and edge case of the reference harness a test, a waiver or an open ticket', () => {
    return Effect.gen(function* () {
      const problems = yield* problemsWithClosed([]);

      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect('fail on rows still planned on an issue that has closed', () => {
    return Effect.gen(function* () {
      const problems = yield* problemsWithClosed([660]);

      assert.deepStrictEqual(problems, ['Issue #660 is closed, but these ids are still planned on it: stacks/format-file, stacks/format-file/1, stacks/format-file/2, stacks/format-file/3.']);
    });
  });
});
