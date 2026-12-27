import type { AccessibilityOptions } from '#src/features/config/model/browser-tests-options.ts';

/**
 * The options every test reads from the configuration's `use`, which `defineBrowserTests` fills from its options: the
 * axe check (`false` where it is off), the problems the page may report (a problem is left out when its text contains
 * one of them) and whether `checkPages` compares its screenshots with baselines.
 */
export interface BrowserTestOptions {
  readonly accessibility: AccessibilityOptions | false;
  readonly ignoredProblems: readonly string[];
  readonly shouldCompareScreenshots: boolean;
}
