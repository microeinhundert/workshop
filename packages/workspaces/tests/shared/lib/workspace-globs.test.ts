import { assert, describe, it } from '@effect/vitest';

import { manifestGlobs, workspaceGlobs } from '#src/shared/lib/workspace-globs.ts';

describe('workspace globs', () => {
  it('reads npm and Yarn arrays of globs', () => {
    assert.deepStrictEqual(
      workspaceGlobs({
        workspaces: ['apps/*', 'packages/*'],
      }),
      ['apps/*', 'packages/*'],
    );
  });

  it("reads Yarn's `{ packages }` form", () => {
    assert.deepStrictEqual(
      workspaceGlobs({
        workspaces: {
          packages: ['packages/*'],
        },
      }),
      ['packages/*'],
    );
  });

  it('reads none from a manifest that declares no workspaces', () => {
    assert.deepStrictEqual(workspaceGlobs({}), []);
  });

  it('names the manifests of the included globs and keeps the negations apart', () => {
    assert.deepStrictEqual(manifestGlobs(['packages/*', '!packages/sandbox', 'projects/*/apps/*']), {
      exclude: ['!packages/sandbox'],
      include: ['packages/*/package.json', 'projects/*/apps/*/package.json'],
    });
  });
});
