import { NodeServices } from '@effect/platform-node';
import { runGlobalSetup } from '@microeinhundert/test-kit';
import { Effect } from 'effect';
import type { TestProject } from 'vite-plus/test/node';

import { type InstalledNode, probeOldNode } from '#tests/helpers/old-node.ts';

/**
 * Hands the tests a Node.js too old for the kits, where the machine has one (`oldNode`).
 */
const handedProbe = Effect.fnUntraced(function* (project: TestProject) {
  const node = yield* probeOldNode;

  yield* Effect.sync(() => {
    project.provide('oldNode', node);
  });
});

/**
 * Vitest's global setup (`globalSetup` in `vite.config.ts`), run once before the test files load: it looks for a
 * Node.js too old for the kits on the machine and hands it to the tests (`oldNode` of `tests/helpers/old-node.ts`), so
 * that a test that runs the launcher under one skips before it runs (`it.effect.skipIf`), as
 * `@microeinhundert/test-kit/other-user-probe` does for another user.
 */
export const setup = (project: TestProject) => {
  return runGlobalSetup(handedProbe(project), NodeServices.layer);
};

declare module 'vitest' {
  /**
   * What the global setup hands the tests.
   */
  export interface ProvidedContext {
    readonly oldNode: InstalledNode | null;
  }
}
