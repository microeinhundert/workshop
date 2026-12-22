import { assert, describe, it } from '@effect/vitest';

import { type Exemptions, HOUSE_CHAI_CONFIG, HOUSE_COVERAGE, houseLint, houseTest, packageConfig } from '#src/app/package-config.ts';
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
        chaiConfig: HOUSE_CHAI_CONFIG,
        coverage: HOUSE_COVERAGE,
        include: ['tests/**/*.test.ts'],
        isolate: false,
        restoreMocks: true,
        testTimeout: 30_000,
        unstubGlobals: true,
      },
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
