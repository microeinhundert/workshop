import { assert, describe, it } from '@effect/vitest';
import { Function } from 'effect';
import { configDefaults } from 'vite-plus/test/config';

import { type Exemptions, HOUSE_CHAI_CONFIG, HOUSE_COVERAGE, HOUSE_EXCLUDE, HOUSE_WORKERS, houseLint, houseTest, houseWorkers, packageConfig, suitesApart } from '#src/app/package-config.ts';
import { HOUSE_PRESET } from '#src/app/preset.ts';

/**
 * An exemption a package adds.
 */
const EXEMPTION: Exemptions[number] = {
  files: ['src/app/bin.ts'],
  rules: {
    'house/no-throw': 'off',
  },
};

/**
 * An override of a preset.
 */
const PRESET_OVERRIDE: Exemptions[number] = {
  files: ['tests/**'],
  rules: {
    'house/no-mutation': 'off',
  },
};

describe('the package configuration', () => {
  it('is the house preset when a package adds no exemption', () => {
    assert.deepStrictEqual(houseLint(), HOUSE_PRESET);
  });

  it('adds a package’s exemptions after the overrides of its preset', () => {
    const preset = {
      ...HOUSE_PRESET,
      jsPlugins: ['./plugin.ts'],
      overrides: [PRESET_OVERRIDE],
    };

    assert.deepStrictEqual(houseLint([EXEMPTION], preset), {
      ...preset,
      overrides: [PRESET_OVERRIDE, EXEMPTION],
    });
  });

  it('runs the suites of tests/ with the house coverage, replaced by a package’s own settings', () => {
    assert.deepStrictEqual(
      houseTest({
        testTimeout: 30_000,
      }),
      {
        ...HOUSE_WORKERS,
        chaiConfig: HOUSE_CHAI_CONFIG,
        coverage: HOUSE_COVERAGE,
        exclude: [...HOUSE_EXCLUDE],
        include: ['tests/**/*.test.ts'],
        isolate: false,
        restoreMocks: true,
        testTimeout: 30_000,
        unstubGlobals: true,
      },
    );
  });

  it('limits the workers of a run to what the runner says, without making the number an input of the suite', () => {
    const workers = houseWorkers((name, { tracked }) => {
      return `${name} tracked: ${tracked}`;
    });

    assert.deepStrictEqual(workers, {
      maxWorkers: 'VITEST_MAX_WORKERS tracked: false',
    });
  });

  it('leaves the number of workers to Vitest where the runner names none', () => {
    assert.deepStrictEqual(houseWorkers(Function.constUndefined), {});
  });

  it('leaves the suites that run apart out of the usual run, beside what Vitest leaves out', () => {
    assert.deepStrictEqual(HOUSE_EXCLUDE, [...configDefaults.exclude, 'tests/**/*.every-page.test.ts', 'tests/**/*.live.test.ts', 'tests/**/*.model-checks.test.ts']);
  });

  it('runs the files of a run apart alone, with the house settings and its own', () => {
    assert.deepStrictEqual(
      suitesApart('model-checks', {
        testTimeout: 120_000,
      }),
      houseTest({
        exclude: configDefaults.exclude,
        include: ['tests/**/*.model-checks.test.ts'],
        name: 'model-checks',
        testTimeout: 120_000,
      }),
    );
  });

  it('shows the compared values whole in the message of a failed assertion', () => {
    const actual = 'The configuration names a rule that no plugin of the package registers.';

    assert.throws(() => {
      assert.strictEqual(actual, 'another message');
    }, `expected '${actual}' to equal 'another message'`);
  });

  it('assembles the lint, the test settings and the other Vite settings of a package', () => {
    const config = packageConfig({
      exemptions: [EXEMPTION],
      pack: {
        format: 'esm',
      },
      test: {
        globals: true,
      },
    });

    assert.deepStrictEqual(config, {
      lint: houseLint([EXEMPTION]),
      pack: {
        format: 'esm',
      },
      test: houseTest({
        globals: true,
      }),
    });
  });

  it('leaves the files a package names out of lint, beside those its preset leaves out', () => {
    const preset = {
      ...HOUSE_PRESET,
      ignorePatterns: ['generated/**'],
    };

    const config = packageConfig({
      ignorePatterns: ['reference/**'],
      preset,
    });

    assert.deepStrictEqual(config.lint?.ignorePatterns, ['generated/**', 'reference/**']);
  });

  it('is the house lint and test settings alone when a package adds nothing', () => {
    assert.deepStrictEqual(packageConfig(), {
      lint: houseLint(),
      test: houseTest(),
    });
  });
});
