import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';
import { eachObjectRows } from '../each-object-rows.ts';
import { namedStorySteps } from '../named-story-steps.ts';
import { noChaiFailureComparison } from '../no-chai-failure-comparison.ts';
import { noDomRectEquality } from '../no-dom-rect-equality.ts';
import { noEffectInPlainTest } from '../no-effect-in-plain-test.ts';
import { noExitFailureAssertion } from '../no-exit-failure-assertion.ts';
import { noExpectedFailure } from '../no-expected-failure.ts';
import { noLiveClockInEffectTests } from '../no-live-clock-in-effect-tests.ts';
import { noModuleMocking } from '../no-module-mocking.ts';
import { noPerTestLayerTimeout } from '../no-per-test-layer-timeout.ts';
import { noRedundantTestServices } from '../no-redundant-test-services.ts';
import { noSharedConsoleReads } from '../no-shared-console-reads.ts';
import { noTryCatchInTests } from '../no-try-catch-in-tests.ts';
import { noVitestSpies } from '../no-vitest-spies.ts';
import { noWidenThenAssert } from '../no-widen-then-assert.ts';
import { preferChaiAssert } from '../prefer-chai-assert.ts';
import { requirePlainCommandRuns } from '../require-plain-command-runs.ts';
import { singleTopLevelSuite } from '../single-top-level-suite.ts';
import { vitestEnvironmentFirst } from '../vitest-environment-first.ts';

/**
 * Rules on test files and the test tooling.
 */
export const testsRules: RuleTable = {
  'each-object-rows': {
    level: 'off',
    note: 'Enabled for tests below, where the case tables are.',
    rule: eachObjectRows,
  },
  'named-story-steps': {
    level: 'off',
    note: 'Enabled for stories below.',
    rule: namedStorySteps,
  },
  'no-chai-failure-comparison': {
    level: 'off',
    note: 'Enabled for tests below; source code makes no assertions.',
    rule: noChaiFailureComparison,
  },
  'no-dom-rect-equality': {
    level: 'error',
    rule: noDomRectEquality,
  },
  'no-effect-in-plain-test': {
    level: 'error',
    rule: noEffectInPlainTest,
  },
  'no-exit-failure-assertion': {
    level: 'off',
    note: 'Enabled for tests below; source code makes no assertions.',
    rule: noExitFailureAssertion,
  },
  'no-expected-failure': {
    level: 'error',
    rule: noExpectedFailure,
  },
  'no-live-clock-in-effect-tests': {
    level: 'error',
    rule: noLiveClockInEffectTests,
  },
  'no-module-mocking': {
    level: 'error',
    rule: noModuleMocking,
  },
  'no-per-test-layer-timeout': {
    level: 'off',
    note: 'Enabled for tests below; only a test opens a `layer(…)` block of `@effect/vitest`.',
    rule: noPerTestLayerTimeout,
  },
  'no-redundant-test-services': {
    level: 'error',
    rule: noRedundantTestServices,
  },
  'no-shared-console-reads': {
    level: 'off',
    note: 'Enabled for tests below; only a test reads the test console.',
    rule: noSharedConsoleReads,
  },
  'no-try-catch-in-tests': {
    level: 'off',
    note: "Enabled for tests below; source code catches through Effect's typed errors under its own rules.",
    rule: noTryCatchInTests,
  },
  'no-vitest-spies': {
    level: 'off',
    note: 'Enabled for tests below; source has no spies to ban.',
    rule: noVitestSpies,
  },
  'no-widen-then-assert': {
    level: 'error',
    rule: noWidenThenAssert,
  },
  'prefer-chai-assert': {
    level: 'error',
    rule: preferChaiAssert,
  },
  'require-plain-command-runs': {
    level: 'off',
    note: "Enabled for tests below; a program prints under the terminal's formatter.",
    rule: requirePlainCommandRuns,
  },
  'single-top-level-suite': {
    level: 'off',
    note: 'Enabled for tests below.',
    rule: singleTopLevelSuite,
  },
  'vitest-environment-first': {
    level: 'error',
    rule: vitestEnvironmentFirst,
  },
};
