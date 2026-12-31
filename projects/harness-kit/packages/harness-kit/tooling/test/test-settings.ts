import { HOUSE_CHAI_CONFIG, HOUSE_COVERAGE, HOUSE_EXCLUDE, HOUSE_WORKERS } from '@microeinhundert/oxlint-config/package-config';
import type { UserConfig } from 'vite-plus';

/**
 * The suites that measure how long the bundled bin takes. They run in a group of their
 * own, one file at a time, after every other suite of the run has finished, so that
 * none of them competes for the machine while they measure.
 */
const TIMING_SUITES = ['tests/**/*.timing.test.ts'];

/**
 * The suites of the kit's own lint rule (`tooling/lint/`), which run where Vitest installs its globals for RuleTester.
 */
const LINT_RULE_SUITES = ['tests/tooling/lint/**/*.test.ts'];

/**
 * The suites that need the shell and the tools of the system itself, a project of their own by whose name the root's
 * task `every` leaves them out of the run it caches on a Mac: Vitest's `--exclude` reaches no project.
 */
const SYSTEM_SHELL_SUITES = ['tests/**/*.system-shell.test.ts'];

/**
 * The test settings of `vite.config.ts`. They live here, not there, because `vite.config.ts` is
 * a source of the bundle (`OWN_SOURCES` in `tooling/pack/bundle-config.ts`): a change to a test
 * setting in it would mark `dist` not current and stop every bundled-bin test until
 * `npm run build`, though nothing of the bundle changed. This folder is no source of the bundle.
 */
export const TEST_SETTINGS: NonNullable<UserConfig['test']> = {
  ...HOUSE_WORKERS,
  chaiConfig: HOUSE_CHAI_CONFIG,
  coverage: {
    ...HOUSE_COVERAGE,
    // The bin's entry modules run only in the built bundle, which the bundled-bin tests spawn
    // (`tests/app/cli.test.ts`, `cli.startup.timing.test.ts` and the other `tests/app/cli.*.test.ts`, through
    // `tests/helpers/bundled-bin.ts`), and V8 counts no line of the source for them: `bin.ts` checks the environment
    // and loads `cli.ts`, which runs the program and ends the process. Left in, they read as untested at 0 %.
    exclude: ['src/app/bin.ts', 'src/app/cli.ts'],
  },
  // Every git the run spawns, the code under test's too, reads an empty global configuration of the run's own and no
  // system one (`tests/helpers/git-config-isolation.ts`); every bundled bin the run spawns keeps its compile cache in a
  // folder of the run's own (`tests/helpers/compile-cache-isolation.ts`); a bundle that is not built or older than its
  // sources is built first (`tests/helpers/bundle-build.ts`), so a single file runs without `npm run build`; where the
  // build is switched off, a bundled-bin test stops on it (`tests/helpers/bundle-freshness.ts`).
  globalSetup: ['tests/helpers/git-config-isolation.ts', 'tests/helpers/compile-cache-isolation.ts', 'tests/helpers/bundle-build.ts', 'tests/helpers/bundle-freshness.ts', '@microeinhundert/test-kit/other-user-probe'],
  isolate: false,
  projects: [
    {
      extends: true,
      test: {
        exclude: [...HOUSE_EXCLUDE, ...TIMING_SUITES, ...LINT_RULE_SUITES, ...SYSTEM_SHELL_SUITES],
        include: ['tests/**/*.test.ts'],
        name: 'suites',
      },
    },
    {
      extends: true,
      test: {
        include: SYSTEM_SHELL_SUITES,
        name: 'system-shell',
      },
    },
    {
      extends: true,
      test: {
        // Oxlint's RuleTester reports every rule case through the global `describe` and `it`.
        globals: true,
        include: LINT_RULE_SUITES,
        name: 'lint-rules',
      },
    },
    {
      extends: true,
      test: {
        fileParallelism: false,
        include: TIMING_SUITES,
        name: 'timing',
        // Group 1 starts once group 0, the suites above, has ended.
        sequence: {
          groupOrder: 1,
        },
      },
    },
  ],
  restoreMocks: true,
  // A suite's report (the hook path's size, the warm hook's CPU time) prints on a passing run too, also where an agent
  // runs the tests and Vitest would otherwise print the console of failing tests only.
  silent: false,
  // Vitest's default of 5 s ends a test that waits for a background build of CodeGraph's
  // index (`tests/helpers/fake-codegraph.ts` and `codegraph-build-logs.ts` wait up to 10 s,
  // and name what they waited for when they give up) or that spawns the bundled bin cold, as
  // the first run on a developer machine does (an empty compile cache, a busy disk). 30 s
  // keeps the helpers' own messages first and lets a cold run finish; a hung test still ends.
  testTimeout: 30_000,
  unstubGlobals: true,
};
