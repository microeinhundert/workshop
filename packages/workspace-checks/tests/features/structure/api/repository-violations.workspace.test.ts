import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Effect } from 'effect';

import { recordedViolations, repositoryViolations } from '#src/features/structure/api/repository-violations.ts';
import { compareWithRecord } from '#src/features/structure/lib/recorded-violations.ts';

layer(NodeServices.layer)('the repository', (it) => {
  it.effect('has exactly the recorded violations of its structure, names and project files', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceRoot(import.meta.dirname);
      const violations = yield* repositoryViolations(root);
      const value = yield* recordedViolations();
      const { stale, unrecorded } = compareWithRecord(violations, value);

      const messages = Array.map(unrecorded, ({ check, message }) => {
        return `${check}: ${message}`;
      });

      assert.deepStrictEqual(messages, [], 'new violations: fix them where the message says');
      assert.deepStrictEqual(stale, [], 'recorded violations that no longer occur: run `npm run record` in packages/workspace-checks and commit the shorter record');
    });
  });
});
