import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { builtInRun, foundSubjects, plainViolations, PROJECTS_DESCRIPTION } from '#tests/helpers/built-in-runs.ts';

layer(NodeServices.layer)('the dependency Check', (it) => {
  it.effect("report a shared workspace that depends on a project's private package, naming the fields that list it", () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          ...PROJECTS_DESCRIPTION,
          checks: [
            {
              id: 'dependency',
              use: 'dependency',
            },
          ],
        },
        {
          'package.json': {
            name: 'root',
            workspaces: ['packages/*', 'projects/*/packages/*'],
          },
          'packages/kit/package.json': {
            dependencies: {
              '@acme/atlas-ui': '*',
              effect: '*',
            },
            devDependencies: {
              '@acme/atlas-ui': '*',
            },
            name: '@acme/kit',
          },
          'projects/atlas/packages/ui/package.json': {
            dependencies: {
              '@acme/kit': '*',
            },
            name: '@acme/atlas-ui',
            private: true,
          },
        },
      );

      assert.deepStrictEqual(plainViolations(report), [
        {
          entry: 'dependency',
          fix: "Remove @acme/atlas-ui from its dependencies and devDependencies: a shared package depends on a project's package only once it is published, so move the code both need to a shared package.",
          message: 'packages/kit (@acme/kit) is shared and lists @acme/atlas-ui, a private package of the project atlas, in its dependencies and devDependencies.',
          subject: 'packages/kit -> @acme/atlas-ui',
        },
      ]);
    });
  });

  it.effect("let a shared workspace depend on a project's published package, as on any npm package", () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          ...PROJECTS_DESCRIPTION,
          checks: [
            {
              id: 'dependency',
              use: 'dependency',
            },
          ],
        },
        {
          'package.json': {
            name: 'root',
            workspaces: ['packages/*', 'projects/*/packages/*'],
          },
          'packages/kit/package.json': {
            devDependencies: {
              '@acme/atlas': '*',
              '@acme/atlas-ui': '*',
            },
            name: '@acme/kit',
          },
          'projects/atlas/packages/atlas/package.json': {
            name: '@acme/atlas',
            private: false,
          },
          'projects/atlas/packages/ui/package.json': {
            name: '@acme/atlas-ui',
            private: true,
          },
        },
      );

      assert.deepStrictEqual(foundSubjects(report), ['dependency: packages/kit -> @acme/atlas-ui']);
    });
  });
});
