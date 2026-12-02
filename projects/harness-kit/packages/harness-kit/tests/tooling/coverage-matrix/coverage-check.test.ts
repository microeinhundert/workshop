import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { packageRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Layer, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { coverageProblems, INVENTORY_DIRECTORY } from '#tooling/coverage-matrix/coverage-check.ts';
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
 * package whose matrix plans the inventory's one entry and both its cases on the given issue; returns the package's
 * folder.
 */
const plannedFixturePackage = Effect.fn('plannedFixturePackage')(function* (issue: number) {
  const path = yield* Path.Path;

  const entries = yield* Effect.forEach(inventoryEntries('01-stand-in.md', STAND_IN_INVENTORY), fingerprintEntry, {
    concurrency: 1,
  });

  const rows = Array.map(entries, (entry) => {
    return {
      cases: Array.map(entry.cases, (edgeCase, index) => {
        return {
          coverage: {
            planned: issue,
          },
          fingerprint: edgeCase.fingerprint,
          id: `stand-in/guard-one/${index + 1}`,
        };
      }),
      coverage: {
        planned: issue,
      },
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
      const fixture = yield* plannedFixturePackage(655);

      const problems = yield* Effect.provideService(coverageProblems(fixture), IssueStates, fixedIssueStates([655]));

      assert.deepStrictEqual(problems, ['Issue #655 is closed, but these ids are still planned on it: stand-in/guard-one, stand-in/guard-one/1, stand-in/guard-one/2.']);
    });
  });
});
