import { assert, describe, it } from '@effect/vitest';

import { dependencyViolations } from '#src/features/structure/lib/workspace-dependencies.ts';

describe('workspace dependencies', () => {
  it('reports a shared package that depends on a project package, and allows the other directions', () => {
    const violations = dependencyViolations([
      {
        dependencies: ['@microeinhundert/atlas-ui', 'effect'],
        exports: [],
        folder: 'packages/kit',
        name: '@microeinhundert/kit',
      },
      {
        dependencies: ['@microeinhundert/kit'],
        exports: [],
        folder: 'projects/atlas/packages/ui',
        name: '@microeinhundert/atlas-ui',
      },
      {
        dependencies: ['@microeinhundert/atlas-ui'],
        exports: [],
        folder: 'projects/beacon/apps/site',
        name: '@microeinhundert/beacon-site',
      },
    ]);

    assert.deepStrictEqual(violations, [
      {
        check: 'dependency',
        message: 'packages/kit (@microeinhundert/kit) is shared and depends on @microeinhundert/atlas-ui of the project atlas: a shared package depends on no project, so code both need moves to a shared package',
        subject: 'packages/kit -> @microeinhundert/atlas-ui',
      },
    ]);
  });
});
