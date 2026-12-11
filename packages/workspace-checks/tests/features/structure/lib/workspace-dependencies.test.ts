import { assert, describe, it } from '@effect/vitest';

import { dependencyViolations } from '#src/features/structure/lib/workspace-dependencies.ts';
import { PROJECTS_LAYOUT } from '#tests/helpers/projects-layout.ts';

describe('workspace dependencies', () => {
  it('reports a shared package that depends on a project package, and allows the other directions', () => {
    const violations = dependencyViolations(PROJECTS_LAYOUT, [
      {
        dependencies: [
          {
            fields: ['dependencies'],
            name: '@microeinhundert/atlas-ui',
          },
          {
            fields: ['dependencies'],
            name: 'effect',
          },
        ],
        exports: [],
        folder: 'packages/kit',
        name: '@microeinhundert/kit',
      },
      {
        dependencies: [
          {
            fields: ['dependencies'],
            name: '@microeinhundert/kit',
          },
        ],
        exports: [],
        folder: 'projects/atlas/packages/ui',
        name: '@microeinhundert/atlas-ui',
      },
      {
        dependencies: [
          {
            fields: ['devDependencies'],
            name: '@microeinhundert/atlas-ui',
          },
        ],
        exports: [],
        folder: 'projects/beacon/apps/site',
        name: '@microeinhundert/beacon-site',
      },
    ]);

    assert.deepStrictEqual(violations, [
      {
        fix: 'Remove @microeinhundert/atlas-ui from its dependencies: a shared package depends on no project, so code both need moves to a shared package.',
        message: 'packages/kit (@microeinhundert/kit) is shared and lists @microeinhundert/atlas-ui of the project atlas in its dependencies.',
        subject: 'packages/kit -> @microeinhundert/atlas-ui',
      },
    ]);
  });
});
