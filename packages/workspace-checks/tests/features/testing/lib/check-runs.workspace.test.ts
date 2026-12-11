import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Effect } from 'effect';

import { CheckIdSchema } from '#src/features/check/model/check.ts';
import type { CheckReport } from '#src/features/check/model/check-report.ts';
import { runConfig } from '#src/features/testing/lib/check-runs.ts';

/**
 * Every finding of a run on a line of its own: each new Violation's entry, message and fix, then each stale baseline
 * entry, so the assertion names them all however many there are (an array's diff shows only its length past a few
 * items).
 */
const runReport = (report: CheckReport): string => {
  const found = Array.map(report.newViolations, ({ entry, fix, message }) => {
    return `${entry}: ${message}\n  Fix: ${fix}`;
  });

  const stale = Array.map(report.staleEntries, ({ entry, subject }) => {
    return `stale baseline entry ${entry}: ${subject} (run \`workspace-checks baseline sync\`)`;
  });

  return Array.join([...found, ...stale], '\n');
};

/**
 * The ids of the structure and text checks, which the root configuration places; `mcp-parity`, `vite-plus-pins` and the
 * repository's own Checks run in suites of their own.
 */
const STRUCTURE_IDS = Array.map(
  ['location', 'nesting', 'name', 'entry-module', 'dependency', 'mention', 'retired-name', 'repository-name', 'project-files', 'broken-link'],
  (id) => {
    return CheckIdSchema.make(id);
  },
);

layer(NodeServices.layer)('the repository', (it) => {
  it.effect('has exactly the Violations its baseline records, by the structure checks of its root configuration', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceRoot(import.meta.dirname);

      const report = yield* runConfig(root, {
        checks: STRUCTURE_IDS,
      });

      assert.deepStrictEqual(report.ran, STRUCTURE_IDS);
      // The report is the assertion's message, which names every finding; the compared arrays print only their length.
      assert.strictEqual(runReport(report), '', runReport(report));
    });
  });
});
