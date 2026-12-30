import { getEnv } from '@voidzero-dev/vite-task-client';
import { Array, Function, UndefinedOr } from 'effect';
import type { UserConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';
import { configDefaults } from 'vite-plus/test/config';

import { COVERAGE } from './coverage-run.ts';
import { HOUSE_PRESET } from './preset.ts';
import { SUITE_FILES_APART, suiteFiles, type SuitesApart } from './suites-apart.ts';

/**
 * The overrides a package adds to the preset: where a house rule does not apply, each with its reason.
 */
export type Exemptions = NonNullable<OxlintConfig['overrides']>;

/**
 * The test settings of a Vite configuration.
 */
export type TestSettings = NonNullable<UserConfig['test']>;

/**
 * The coverage of `npm run test:coverage` (`COVERAGE`): it fails below 90% of the lines, the branches or the functions
 * of the package's `src/`, and a failing suite still prints the coverage table and the thresholds it misses, so one run
 * shows both. A package that leaves modules out spreads it with its own `exclude`.
 */
export const HOUSE_COVERAGE = {
  enabled: COVERAGE,
  include: ['src/**/*.ts'],
  provider: 'v8',
  reportOnFailure: true,
  thresholds: {
    branches: 90,
    functions: 90,
    lines: 90,
  },
} as const satisfies TestSettings['coverage'];

/**
 * How Chai words a failed assertion: the compared values whole, where it cuts each at 40 characters by default, so that
 * the message, all that the agents' reporters and the JSON report print of a failure, says what differed.
 */
export const HOUSE_CHAI_CONFIG = {
  truncateThreshold: 0,
} as const satisfies TestSettings['chaiConfig'];

/**
 * How many workers a test run may use where `VITEST_MAX_WORKERS` limits it, as the root `npm run check` does, which
 * runs several suites at once; nothing where it does not. Vitest reads the variable itself, but `vp run` keeps it from
 * the suites it caches, so it is asked of the runner here: untracked, since a suite passes with any number of workers.
 */
export const houseWorkers = (ask: (name: string, options: { readonly tracked: boolean }) => string | undefined): Pick<TestSettings, 'maxWorkers'> => {
  const answer = ask('VITEST_MAX_WORKERS', {
    tracked: false,
  });

  return UndefinedOr.match(answer, {
    onDefined: (maxWorkers) => {
      return {
        maxWorkers,
      };
    },
    onUndefined: Function.constant({}),
  });
};

/**
 * The limit of workers the runner of this process says ({@link houseWorkers}).
 */
export const HOUSE_WORKERS = houseWorkers(getEnv);

/**
 * What the usual run of a package leaves out: what Vitest does by default, and the suites that run apart
 * ({@link SUITE_FILES_APART}). A package that leaves more out spreads it into its own `exclude`.
 */
export const HOUSE_EXCLUDE: readonly string[] = [...configDefaults.exclude, ...SUITE_FILES_APART];

/**
 * A package's lint configuration: the preset (the house preset, or one with a project's rule plugins added), the
 * package's exemptions after the preset's own overrides, and the files it leaves out of lint (`ignorePatterns`, globs
 * from the package's folder) beside those the preset leaves out.
 */
export const houseLint = (exemptions: Exemptions = [], preset: OxlintConfig = HOUSE_PRESET, ignorePatterns: readonly string[] = []): OxlintConfig => {
  const lint: OxlintConfig = {
    ...preset,
    overrides: [...(preset.overrides ?? []), ...exemptions],
  };

  if (Array.isReadonlyArrayEmpty(ignorePatterns)) {
    return lint;
  }

  return {
    ...lint,
    ignorePatterns: [...(preset.ignorePatterns ?? []), ...ignorePatterns],
  };
};

/**
 * A package's test settings: the suites of `tests/` but those that run apart ({@link HOUSE_EXCLUDE}) in one shared
 * module graph, mocks and stubbed globals restored after each test, with {@link HOUSE_COVERAGE},
 * {@link HOUSE_CHAI_CONFIG} and {@link HOUSE_WORKERS}; the package's own settings replace these.
 */
export const houseTest = (settings: TestSettings = {}): TestSettings => {
  return {
    ...HOUSE_WORKERS,
    chaiConfig: HOUSE_CHAI_CONFIG,
    coverage: HOUSE_COVERAGE,
    exclude: [...HOUSE_EXCLUDE],
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
    ...settings,
  };
};

/**
 * The test settings of a kind of suites that runs apart: its files alone, with the
 * house settings and what the run adds. They stand in the package's `<name>.config.ts`.
 */
export const suitesApart = (name: SuitesApart, settings: TestSettings = {}): TestSettings => {
  return houseTest({
    ...settings,
    exclude: [...configDefaults.exclude],
    include: [suiteFiles(name)],
    name,
  });
};

/**
 * What a package's configuration adds to the house settings: its exemptions, the preset when it adds rule plugins, its
 * own test settings and any other Vite settings (`pack`, `plugins`).
 */
interface PackageConfigOptions extends Omit<UserConfig, 'lint' | 'test'> {
  readonly exemptions?: Exemptions;
  /**
   * The files no rule reads, as globs from the package's folder: a vendored folder,
   * a generated table. A file that only some rules do not fit is an exemption.
   */
  readonly ignorePatterns?: readonly string[];
  readonly preset?: OxlintConfig;
  readonly test?: TestSettings;
}

/**
 * A package's whole Vite configuration: {@link houseLint} and {@link houseTest} with what the package adds.
 */
export const packageConfig = ({ exemptions, ignorePatterns, preset, test, ...settings }: PackageConfigOptions = {}): UserConfig => {
  return {
    ...settings,
    lint: houseLint(exemptions, preset, ignorePatterns),
    test: houseTest(test),
  };
};
