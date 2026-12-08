import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Effect } from 'effect';

import { recordedViolations, repositoryViolations } from '#src/features/structure/api/repository-violations.ts';
import { compareWithRecord, comparisonReport } from '#src/features/structure/lib/recorded-violations.ts';

layer(NodeServices.layer)('the repository', (it) => {
  it.effect('has exactly the recorded violations of its structure, names and project files', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceRoot(import.meta.dirname);
      const violations = yield* repositoryViolations(root);
      const value = yield* recordedViolations();
      const comparison = compareWithRecord(violations, value);

      // The report is the assertion's message, which names every finding; the compared arrays print only their length.
      assert.strictEqual(comparisonReport(comparison), '', comparisonReport(comparison));
    });
  });
});
