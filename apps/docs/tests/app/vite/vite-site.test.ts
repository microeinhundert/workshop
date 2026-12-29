import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { CONTRIBUTION_STYLES, docsSiteConfig } from '#src/app/vite/vite-site.ts';
import { PROFILE } from '#tests/fixtures/projects/fixture/apps/docs/src/shared/model/profile.ts';

/**
 * The folder of a project's docs app in a repository that does not exist.
 */
const DIRECTORY = '/work/repo/projects/alpha/apps/docs';

describe('the Vite configuration of a docs app', () => {
  it("serves the project's sub-site below the deployment's base path, with Vite's root at the app", () => {
    const config = docsSiteConfig({
      basePath: '/fixture-base/',
      directory: DIRECTORY,
      profile: PROFILE,
    });

    assert.strictEqual(config.base, '/fixture-base/alpha/');
    assert.strictEqual(config.root, DIRECTORY);
  });

  it("points the shell's stylesheet import at the project's own", () => {
    const config = docsSiteConfig({
      basePath: '/fixture-base/',
      directory: DIRECTORY,
      profile: PROFILE,
    });

    assert.deepStrictEqual(config.resolve?.alias, {
      [CONTRIBUTION_STYLES]: `${DIRECTORY}/src/app/contribution.css`,
    });
  });

  it('roots Vite where it is told, and leaves React Router out of a test run', () => {
    const build = docsSiteConfig({
      basePath: '/fixture-base/',
      directory: DIRECTORY,
      profile: PROFILE,
    });

    const test = docsSiteConfig({
      basePath: '/fixture-base/',
      directory: DIRECTORY,
      framework: false,
      profile: PROFILE,
      root: '/work/repo/apps/docs',
    });

    assert.strictEqual(test.root, '/work/repo/apps/docs');
    assert.lengthOf(Option.getOrThrow(Option.fromUndefinedOr(build.plugins)), 5);
    assert.lengthOf(Option.getOrThrow(Option.fromUndefinedOr(test.plugins)), 3);
  });
});
