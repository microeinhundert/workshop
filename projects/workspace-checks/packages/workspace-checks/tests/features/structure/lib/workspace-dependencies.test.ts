import { assert, describe, it } from '@effect/vitest';

import { dependencyViolations } from '#src/features/structure/lib/workspace-dependencies.ts';
import { PROJECTS_LAYOUT } from '#tests/helpers/projects-layout.ts';

describe('workspace dependencies', () => {
  it("reports a shared package that depends on a project's private package, and allows its published one and the other directions", () => {
    const violations = dependencyViolations(PROJECTS_LAYOUT, [
      {
        dependencies: [
          {
            fields: ['dependencies'],
            name: '@microeinhundert/atlas-ui',
          },
          {
            fields: ['devDependencies'],
            name: '@microeinhundert/atlas',
          },
          {
            fields: ['dependencies'],
            name: 'effect',
          },
        ],
        exports: [],
        folder: 'packages/kit',
        name: '@microeinhundert/kit',
        private: true,
      },
      {
        dependencies: [],
        exports: [],
        folder: 'projects/atlas/packages/atlas',
        name: '@microeinhundert/atlas',
        private: false,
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
        private: true,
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
        private: true,
      },
    ]);

    assert.deepStrictEqual(violations, [
      {
        fix: "Remove @microeinhundert/atlas-ui from its dependencies: a shared package depends on a project's package only once it is published, so move the code both need to a shared package.",
        message: 'packages/kit (@microeinhundert/kit) is shared and lists @microeinhundert/atlas-ui, a private package of the project atlas, in its dependencies.',
        subject: 'packages/kit -> @microeinhundert/atlas-ui',
      },
    ]);
  });
});
