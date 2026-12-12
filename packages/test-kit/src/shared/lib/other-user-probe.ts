import { NodeServices } from '@effect/platform-node';
import { Effect, Option } from 'effect';
import type { TestProject } from 'vite-plus/test/node';

import { runGlobalSetup } from '#src/shared/lib/global-setup.ts';
import { probeAsNobody } from '#src/shared/lib/other-user.ts';

/**
 * Hands the tests whether they can become the user `nobody` (`canBecomeNobody`).
 */
const handedProbe = Effect.fnUntraced(function* (project: TestProject) {
  const probed = yield* probeAsNobody('exit 0');

  yield* Effect.sync(() => {
    project.provide('canBecomeNobody', Option.isSome(probed));
  });
});

/**
 * Vitest's global setup (`globalSetup` in the package's test settings, as
 * `@microeinhundert/test-kit/shared/lib/other-user-probe.ts`), run once before the test files load: it probes whether
 * the run can become the user `nobody` and hands the answer to the tests (`canBecomeNobody` of `other-user.ts`), so
 * that a test that needs it skips before it runs (`it.effect.skipIf`). A skip raised inside `it.effect`
 * (`context.skip`) makes the Effect test runner print an `ERROR … test is skipped` line, which reads as a failure
 * though the summary counts a skip.
 */
export const setup = (project: TestProject) => {
  return runGlobalSetup(handedProbe(project), NodeServices.layer);
};
