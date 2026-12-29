import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';
import type { UserConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

import { docsContributionConfig } from '#src/app/vite/vite-contribution.ts';
import { PROFILE } from '#tests/fixtures/projects/fixture/apps/docs/src/shared/model/profile.ts';

/**
 * The folder of a project's docs app in a repository that does not exist.
 */
const DIRECTORY = '/work/repo/projects/alpha/apps/docs';

/**
 * An exemption of the project's own.
 */
const PROJECT_EXEMPTION: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/shared/model/glossary-links.ts'],
  rules: {
    'house/no-mutation': 'off',
  },
};

/**
 * The files the lint overrides of a configuration name.
 */
const exemptedFiles = (config: UserConfig) => {
  return Array.flatMap(config.lint?.overrides ?? [], (override) => {
    return override.files;
  });
};

describe('the Vite configuration of a docs contribution', () => {
  it("exempts the files every contribution has by its layout from the house rules, and adds the project's own after them", () => {
    const files = exemptedFiles(
      docsContributionConfig({
        directory: DIRECTORY,
        exemptions: [PROJECT_EXEMPTION],
        mode: 'test',
        profile: PROFILE,
      }),
    );

    assert.includeMembers(files, ['examples/**', 'src/app/contribution.ts', 'src/shared/model/glossary-links.ts']);
    assert.deepStrictEqual(Array.last(files), Option.some('src/shared/model/glossary-links.ts'));
  });

  it("starts the shell's page generator before the suites, runs them uncached in one worker, and the examples' tests beside them", () => {
    const { test } = docsContributionConfig({
      directory: DIRECTORY,
      mode: 'test',
      profile: PROFILE,
    });

    assert.match(String(test?.globalSetup), /\/src\/app\/vite\/generated-pages-setup\.ts$/u);
    assert.strictEqual(test?.fsModuleCache, false);
    assert.strictEqual(test?.isolate, false);
    assert.deepStrictEqual(test?.include, ['tests/**/*.test.ts', 'examples/**/*.test.ts']);
  });

  it('leaves React Router out of a test run and takes it into a build', () => {
    const test = docsContributionConfig({
      directory: DIRECTORY,
      mode: 'test',
      profile: PROFILE,
    });

    const build = docsContributionConfig({
      directory: DIRECTORY,
      mode: 'production',
      profile: PROFILE,
    });

    assert.lengthOf(Option.getOrThrow(Option.fromUndefinedOr(test.plugins)), 3);
    assert.lengthOf(Option.getOrThrow(Option.fromUndefinedOr(build.plugins)), 5);
  });
});
