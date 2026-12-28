import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { packageRoot } from '@microeinhundert/workspaces';
import { Array, Effect, Layer, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { coverageProblems, INVENTORY_DIRECTORY } from '#tooling/coverage-matrix/coverage-check.ts';
import type { PlannedCoverageSchema, TestsCoverageSchema } from '#tooling/coverage-matrix/coverage-matrix.ts';
import { fingerprintEntry, inventoryEntries } from '#tooling/coverage-matrix/inventory-cases.ts';
import { type IssueState, IssueStates } from '#tooling/coverage-matrix/issue-states.ts';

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
  const root = yield* packageRoot(import.meta.dirname);

  return yield* Effect.provideService(coverageProblems(root), IssueStates, fixedIssueStates(closed));
});

/**
 * A stand-in inventory of one entry with two edge cases.
 */
const STAND_IN_INVENTORY = unindent`
  ### guard-one.sh

  - **Edge cases covered:**
    - A shared branch blocks.
    - A detached HEAD passes.
`;

/**
 * A stand-in repository (its root `package.json` declares the workspaces) with a stand-in inventory and a stand-in
 * package whose matrix gives the inventory's one entry and both its cases the given coverage, beside a test file that
 * declares one test; returns the package's folder.
 */
const fixturePackage = Effect.fn('fixturePackage')(function* (coverage: typeof PlannedCoverageSchema.Encoded | typeof TestsCoverageSchema.Encoded) {
  const path = yield* Path.Path;

  const entries = yield* Effect.forEach(inventoryEntries('01-stand-in.md', STAND_IN_INVENTORY), fingerprintEntry, {
    concurrency: 1,
  });

  const rows = Array.map(entries, (entry) => {
    return {
      cases: Array.map(entry.cases, (edgeCase, index) => {
        return {
          coverage,
          fingerprint: edgeCase.fingerprint,
          id: `stand-in/guard-one/${index + 1}`,
        };
      }),
      coverage,
      fingerprint: entry.fingerprint,
      id: 'stand-in/guard-one',
      inventory: entry.inventory,
    };
  });

  const root = yield* temporaryDirectory({
    [`${INVENTORY_DIRECTORY}/01-stand-in.md`]: STAND_IN_INVENTORY,
    'package.json': {
      workspaces: ['packages/*'],
    },
    'packages/stand-in/tests/guard-one.test.ts': "it('blocks a commit on a shared branch', () => {});\n",
    'packages/stand-in/tooling/coverage-matrix/coverage-matrix.json': {
      entries: rows,
    },
  });

  return path.join(root, 'packages', 'stand-in');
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
      const fixture = yield* fixturePackage({
        planned: 655,
      });

      const problems = yield* Effect.provideService(coverageProblems(fixture), IssueStates, fixedIssueStates([655]));

      assert.deepStrictEqual(problems, ['Issue #655 is closed, but these ids are still planned on it: stand-in/guard-one, stand-in/guard-one/1, stand-in/guard-one/2.']);
    });
  });

  it.effect('fail on rows that name a test by a title its file no longer declares, with the row and the file', () => {
    return Effect.gen(function* () {
      const renamed = yield* fixturePackage({
        tests: ['tests/guard-one.test.ts > block a commit on a shared branch'],
      });

      const kept = yield* fixturePackage({
        tests: ['tests/guard-one.test.ts > blocks a commit on a shared branch'],
      });

      const problems = yield* Effect.forEach([renamed, kept], coverageProblems, {
        concurrency: 1,
      }).pipe(Effect.provideService(IssueStates, fixedIssueStates([])));

      const unknown = Array.map(['stand-in/guard-one', 'stand-in/guard-one/1', 'stand-in/guard-one/2'], (id) => {
        return `The id ${id} maps to the test "tests/guard-one.test.ts > block a commit on a shared branch", which does not exist.`;
      });

      assert.deepStrictEqual(problems, [unknown, []]);
    });
  });
});
