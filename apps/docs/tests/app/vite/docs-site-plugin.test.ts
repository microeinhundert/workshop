import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { loadSiteModule, resolveSiteModule } from '#src/app/vite/docs-site-plugin.ts';
import { siteLocation } from '#src/app/vite/site-location.ts';

/**
 * A project at a fixture path and base.
 */
const SITE = {
  contributionModule: '/work/repo/projects/alpha/apps/docs/src/contribution.ts',
  location: siteLocation('/work/repo/projects/alpha/apps/docs', '/fixture-base/'),
};

describe('the docs site module', () => {
  it('resolves the virtual module of the site, and no other', () => {
    assert.deepStrictEqual(resolveSiteModule('virtual:docs-site'), Option.some('\0virtual:docs-site'));
    assert.deepStrictEqual(resolveSiteModule('virtual:other'), Option.none());
  });

  it.effect("loads the project's contribution, its name and the place its sub-site is served", () => {
    return Effect.gen(function* () {
      const loaded = yield* loadSiteModule(SITE, '\0virtual:docs-site');
      const source = Option.getOrThrow(loaded);

      assert.include(source, 'import contribution from "/work/repo/projects/alpha/apps/docs/src/contribution.ts";');
      assert.include(source, 'export const PROJECT = "alpha";');
      assert.include(source, 'export const SITE_BASE = "/fixture-base/alpha/";');
      assert.include(source, 'export const DOCS_TITLE = contribution.title;');
    });
  });

  it.effect('loads no other module', () => {
    return Effect.gen(function* () {
      const source = yield* loadSiteModule(SITE, '/work/repo/other.ts');

      assert.deepStrictEqual(source, Option.none());
    });
  });
});
