import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { builtInRun, foundSubjects, plainViolations, PROJECTS_DESCRIPTION } from '#tests/helpers/built-in-runs.ts';

/**
 * The entries of the three workspace checks, each with its constructor's name as its id.
 */
const WORKSPACE_ENTRIES = Array.map(['location', 'nesting', 'name'], (id) => {
  return {
    id,
    use: id,
  };
});

/**
 * A repository of projects with a workspace in no workspace folder, one inside another, a misnamed project package and
 * a shared package named after a project.
 */
const PROJECT_REPOSITORY = {
  'package.json': {
    name: 'root',
    workspaces: ['apps/*', 'packages/*', 'projects/*/apps/*', 'projects/*/packages/*', 'tools/*', 'packages/kit/fixtures'],
  },
  'packages/atlas-ui/package.json': {
    name: '@acme/atlas-ui',
  },
  'packages/kit/fixtures/package.json': {
    name: '@acme/fixtures',
  },
  'packages/kit/package.json': {
    name: '@acme/kit',
  },
  'projects/atlas/apps/site/package.json': {
    name: '@acme/atlas-site',
  },
  'projects/atlas/packages/atlas/package.json': {
    name: '@acme/atlas',
  },
  'projects/atlas/packages/ui/package.json': {
    name: '@other/ui',
  },
  'tools/release/package.json': {
    name: '@acme/release',
  },
};

layer(NodeServices.layer)('the location, nesting and name Checks', (it) => {
  it.effect('report the workspaces outside the configured places, inside another or misnamed, each under its entry', () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          ...PROJECTS_DESCRIPTION,
          checks: WORKSPACE_ENTRIES,
        },
        PROJECT_REPOSITORY,
      );

      assert.deepStrictEqual(foundSubjects(report), ['location: packages/kit/fixtures', 'location: tools/release', 'nesting: packages/kit/fixtures', 'name: packages/atlas-ui', 'name: projects/atlas/packages/ui']);
    });
  });

  it.effect('name the places, the expected names and the configuration file in their message and fix', () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          ...PROJECTS_DESCRIPTION,
          checks: WORKSPACE_ENTRIES,
        },
        {
          'package.json': {
            name: 'root',
            workspaces: ['tools/*', 'projects/*/packages/*'],
          },
          'projects/atlas/packages/ui/package.json': {
            name: '@other/ui',
          },
          'tools/release/package.json': {
            name: '@acme/release',
          },
        },
      );

      assert.deepStrictEqual(plainViolations(report), [
        {
          entry: 'location',
          fix: 'Move it into one of those places, or add its place to the layout of workspace-checks.config.json.',
          message: 'tools/release (@acme/release) sits outside the places a workspace may sit in: apps/*, packages/*, projects/*/apps/*, projects/*/packages/*.',
          subject: 'tools/release',
        },
        {
          entry: 'name',
          fix: "Name it @acme/atlas or @acme/atlas-ui, as the naming of workspace-checks.config.json says; a shared package's name never starts with a project's name.",
          message: 'projects/atlas/packages/ui is named @other/ui.',
          subject: 'projects/atlas/packages/ui',
        },
      ]);
    });
  });

  it.effect("follow the configured places and a project package's shape", () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          checks: WORKSPACE_ENTRIES,
          layout: {
            projects: {
              folder: 'work',
              globs: ['libs/*'],
            },
            shared: ['tools/*'],
          },
          naming: {
            projectPackage: '{scope}{project}.{name}',
            scope: '@corp/',
          },
        },
        {
          'package.json': {
            name: 'root',
            workspaces: ['tools/*', 'work/*/libs/*', 'packages/*'],
          },
          'packages/kit/package.json': {
            name: '@corp/kit',
          },
          'tools/release/package.json': {
            name: '@corp/release',
          },
          'work/atlas/libs/ui/package.json': {
            name: '@corp/atlas.ui',
          },
          'work/beacon/libs/core/package.json': {
            name: '@corp/beacon-core',
          },
        },
      );

      assert.deepStrictEqual(foundSubjects(report), ['location: packages/kit', 'name: work/beacon/libs/core']);
    });
  });

  it.effect('run in a repository without projects, where a project package cannot exist', () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          checks: WORKSPACE_ENTRIES,
          layout: {
            shared: ['packages/*'],
          },
          naming: {
            scope: '@solo/',
          },
        },
        {
          'package.json': {
            name: 'root',
            workspaces: ['packages/*', 'projects/*/packages/*'],
          },
          'packages/kit/package.json': {
            name: '@solo/kit',
          },
          'packages/util/package.json': {
            name: 'util',
          },
          'projects/atlas/packages/ui/package.json': {
            name: '@solo/atlas-ui',
          },
        },
      );

      assert.deepStrictEqual(foundSubjects(report), ['location: projects/atlas/packages/ui', 'name: packages/util']);
    });
  });

  it.effect('report a shared workspace that depends on a project package, naming the fields that list it', () => {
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
          },
        },
      );

      assert.deepStrictEqual(plainViolations(report), [
        {
          entry: 'dependency',
          fix: 'Remove @acme/atlas-ui from its dependencies and devDependencies: a shared package depends on no project, so code both need moves to a shared package.',
          message: 'packages/kit (@acme/kit) is shared and lists @acme/atlas-ui of the project atlas in its dependencies and devDependencies.',
          subject: 'packages/kit -> @acme/atlas-ui',
        },
      ]);
    });
  });

  it.effect("report an entry module not named after its export, a project package's own name taken from the configured shape", () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          ...PROJECTS_DESCRIPTION,
          checks: [
            {
              id: 'entry-module',
              use: 'entry-module',
            },
          ],
        },
        {
          'package.json': {
            name: 'root',
            workspaces: ['packages/*', 'projects/*/packages/*'],
          },
          'packages/kit/package.json': {
            exports: {
              '.': './src/app/main.ts',
            },
            name: '@acme/kit',
          },
          'projects/atlas/packages/atlas/package.json': {
            exports: {
              '.': './src/app/atlas.ts',
            },
            name: '@acme/atlas',
          },
          'projects/atlas/packages/ui/package.json': {
            exports: {
              '.': './src/app/ui.ts',
            },
            name: '@acme/atlas-ui',
          },
        },
      );

      assert.deepStrictEqual(foundSubjects(report), ['entry-module: packages/kit: . -> ./src/app/main.ts']);
      assert.match(report.violations[0]?.fix ?? '', /^Name the module kit\.ts: /u);
    });
  });
});
