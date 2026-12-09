import { effectUiTestFileKind } from '../effect-ui-test-file-kind.ts';
import { noExitFailureAssertion } from '../no-exit-failure-assertion.ts';
import { noLiveClockInEffectTests } from '../no-live-clock-in-effect-tests.ts';
import { noModuleMocking } from '../no-module-mocking.ts';
import { noPerTestLayerTimeout } from '../no-per-test-layer-timeout.ts';
import { noRedundantTestServices } from '../no-redundant-test-services.ts';
import { noSharedConsoleReads } from '../no-shared-console-reads.ts';
import { noSharedMemoryHistory } from '../no-shared-memory-history.ts';
import { noTryCatchInTests } from '../no-try-catch-in-tests.ts';
import { noVitestSpies } from '../no-vitest-spies.ts';
import { noWidenThenAssert } from '../no-widen-then-assert.ts';
import { preferChaiAssert } from '../prefer-chai-assert.ts';
import { singleTopLevelSuite } from '../single-top-level-suite.ts';
import { testHostBeneathAppLayers } from '../test-host-beneath-app-layers.ts';
import { vitestEnvironmentFirst } from '../vitest-environment-first.ts';

/**
 * Rules on test files and the test tooling.
 */
export const testsRules = {
  'effect-ui-test-file-kind': effectUiTestFileKind,
  'no-exit-failure-assertion': noExitFailureAssertion,
  'no-live-clock-in-effect-tests': noLiveClockInEffectTests,
  'no-module-mocking': noModuleMocking,
  'no-per-test-layer-timeout': noPerTestLayerTimeout,
  'no-redundant-test-services': noRedundantTestServices,
  'no-shared-console-reads': noSharedConsoleReads,
  'no-shared-memory-history': noSharedMemoryHistory,
  'no-try-catch-in-tests': noTryCatchInTests,
  'no-vitest-spies': noVitestSpies,
  'no-widen-then-assert': noWidenThenAssert,
  'prefer-chai-assert': preferChaiAssert,
  'single-top-level-suite': singleTopLevelSuite,
  'test-host-beneath-app-layers': testHostBeneathAppLayers,
  'vitest-environment-first': vitestEnvironmentFirst,
};
