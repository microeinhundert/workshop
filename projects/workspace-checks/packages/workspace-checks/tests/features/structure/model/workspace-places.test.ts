import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { isWorkspacePlace } from '#src/features/structure/model/workspace-places.ts';

/**
 * A layout of the given shared globs and no projects.
 */
const sharedLayout = (shared: readonly string[]) => {
  return {
    shared,
  };
};

/**
 * The folders of a list that are places of the layout.
 */
const placesAmong = (shared: readonly string[], folders: readonly string[]) => {
  return Array.filter(folders, (folder) => {
    return isWorkspacePlace(sharedLayout(shared), folder);
  });
};

describe('workspace places', () => {
  it('matches a `*` within one folder name and a `**` across any run of folders', () => {
    assert.deepStrictEqual(placesAmong(['packages/*'], ['packages/kit', 'packages/kit/fixtures', 'apps/site', 'packages']), ['packages/kit']);
    assert.deepStrictEqual(placesAmong(['tools/**'], ['tools', 'tools/release', 'tools/release/cli', 'apps/tools']), ['tools', 'tools/release', 'tools/release/cli']);
    assert.deepStrictEqual(placesAmong(['libs/*-kit', 'apps/site'], ['libs/effect-kit', 'libs/kit', 'libs/effect-kit-ui', 'apps/site']), ['libs/effect-kit', 'apps/site']);
    assert.deepStrictEqual(placesAmong(['libs/a*b*c'], ['libs/abc', 'libs/axbyc', 'libs/acb', 'libs/ab']), ['libs/abc', 'libs/axbyc']);
  });

  it('matches a `?` as one character of a folder name and a `{a,b}` as either alternative', () => {
    assert.deepStrictEqual(placesAmong(['packages/?'], ['packages/a', 'packages/ab', 'packages']), ['packages/a']);
    assert.deepStrictEqual(placesAmong(['apps/{web,api}'], ['apps/web', 'apps/api', 'apps/cli', 'apps/{web,api}']), ['apps/web', 'apps/api']);
  });

  it('gives a project the globs of a project folder below the projects folder', () => {
    const layout = {
      projects: {
        folder: 'work/',
        globs: ['libs/*'],
      },
      shared: [],
    };

    assert.isTrue(isWorkspacePlace(layout, 'work/atlas/libs/ui'));
    assert.isFalse(isWorkspacePlace(layout, 'work/libs/ui'));
  });
});
