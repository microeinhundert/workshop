import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { PAGES_ORIGIN, projectOf, repositoryRootOf, siteLocation, withSlashes } from '#src/app/vite/site-location.ts';

describe('site location', () => {
  it('gives a base path a slash at each end, and the root for none', () => {
    assert.strictEqual(withSlashes('/fixture-base'), '/fixture-base/');
    assert.strictEqual(withSlashes('fixture-base'), '/fixture-base/');
    assert.strictEqual(withSlashes('/fixture-base/'), '/fixture-base/');
    assert.strictEqual(withSlashes(''), '/');
    assert.strictEqual(withSlashes('/'), '/');
  });

  it('names the project from the folder of its docs app, wherever the repository lies', () => {
    assert.deepStrictEqual(projectOf('/work/repo/projects/alpha/apps/docs'), Option.some('alpha'));
    assert.deepStrictEqual(projectOf('/projects/beta/apps/docs'), Option.some('beta'));
  });

  it('names none for a folder that is not the docs app of a project', () => {
    assert.deepStrictEqual(projectOf('/work/repo/apps/docs'), Option.none());
    assert.deepStrictEqual(projectOf('/work/repo/projects/alpha/apps/site'), Option.none());
    assert.deepStrictEqual(projectOf('/work/repo/projects/alpha/packages/docs'), Option.none());
  });

  it('serves a project below the base path, under its folder name, at the absolute URL Pages gives it', () => {
    assert.deepStrictEqual(siteLocation('/work/repo/projects/alpha/apps/docs', '/fixture-base/'), {
      base: '/fixture-base/alpha/',
      project: 'alpha',
      storybookBase: '/fixture-base/storybook/',
      storybookUrl: `${PAGES_ORIGIN}/fixture-base/storybook/`,
      url: `${PAGES_ORIGIN}/fixture-base/alpha/`,
    });
  });

  it('serves a project at the top for a deployment with no base path', () => {
    assert.strictEqual(siteLocation('/work/repo/projects/alpha/apps/docs', '/').base, '/alpha/');
  });

  it('finds the repository four folders above the docs app of a project', () => {
    assert.strictEqual(repositoryRootOf('/work/repo/projects/alpha/apps/docs'), '/work/repo');
  });

  it('fails for a folder that is not the docs app of a project, naming the convention', () => {
    assert.throws(() => {
      siteLocation('/work/repo/apps/docs', '/');
    }, 'projects/<project>/apps/docs');
  });
});
