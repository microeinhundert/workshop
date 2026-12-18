import type { UserConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

import { COVERAGE } from './coverage-run.ts';
import { HOUSE_PRESET } from './preset.ts';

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
 * A package's lint configuration: the preset (the house preset, or one with a project's rule plugins added) and the
 * package's exemptions after the preset's own overrides.
 */
export const houseLint = (exemptions: Exemptions = [], preset: OxlintConfig = HOUSE_PRESET): OxlintConfig => {
  return {
    ...preset,
    overrides: [...(preset.overrides ?? []), ...exemptions],
  };
};

/**
 * A package's test settings: the suites of `tests/` in one shared module graph, mocks and stubbed globals restored
 * after each test, with {@link HOUSE_COVERAGE}; the package's own settings replace these.
 */
export const houseTest = (settings: TestSettings = {}): TestSettings => {
  return {
    coverage: HOUSE_COVERAGE,
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
    ...settings,
  };
};

/**
 * What a package's configuration adds to the house settings: its exemptions, the preset when it adds rule plugins, its
 * own test settings and any other Vite settings (`pack`, `plugins`).
 */
interface PackageConfigOptions extends Omit<UserConfig, 'lint' | 'test'> {
  readonly exemptions?: Exemptions;
  readonly preset?: OxlintConfig;
  readonly test?: TestSettings;
}

/**
 * A package's whole Vite configuration: {@link houseLint} and {@link houseTest} with what the package adds.
 */
export const packageConfig = ({ exemptions, preset, test, ...settings }: PackageConfigOptions = {}): UserConfig => {
  return {
    ...settings,
    lint: houseLint(exemptions, preset),
    test: houseTest(test),
  };
};
