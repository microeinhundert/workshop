import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect } from 'effect';

import { STALE_BUILDS_CONSTRUCTOR } from '#src/features/workspace/lib/stale-builds-constructor.ts';
import { newViolations } from '#tests/helpers/new-violations.ts';

/**
 * A step that builds the kit of the fixture, from the docs app beside it.
 */
const KIT_STEP = 'node ../kit/tooling/pack/build-if-stale.ts';

/**
 * A repository with a kit that builds itself where it is stale, a library that
 * has no such step, and a docs app with the given scripts and `turbo.json`.
 */
const repositoryWith = ({ scripts, turbo }: { readonly scripts: { readonly [Name in string]: string }; readonly turbo: string }) => {
  return {
    'package.json': {
      name: 'root',
      workspaces: ['packages/*'],
    },
    'packages/docs/package.json': {
      name: '@demo/docs',
      scripts,
    },
    'packages/docs/turbo.json': turbo,
    'packages/kit/package.json': {
      name: '@demo/kit',
    },
    'packages/kit/tooling/pack/build-if-stale.ts': 'export {};\n',
    'packages/library/package.json': {
      name: '@demo/library',
      scripts: {
        lint: 'house-lint',
      },
    },
    'packages/library/turbo.json': '{ "tags": ["library"] }',
  };
};

layer(NodeServices.layer)('Stale builds', (it) => {
  it.effect("reports a script that reads a kit's build with no step before it that rebuilds a stale one", () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(
        STALE_BUILDS_CONSTRUCTOR,
        repositoryWith({
          scripts: {
            lint: 'house-lint',
            pretypecheck: KIT_STEP,
            typecheck: 'tsc',
          },
          turbo: '{ "tasks": { "lint": { "dependsOn": ["@demo/kit#build"] }, "typecheck": { "dependsOn": ["@demo/kit#build"] } } }',
        }),
      );

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('stale-builds'),
          fix: 'Give packages/docs/package.json a `prelint` script that runs `node ../kit/tooling/pack/build-if-stale.ts`, joined with ` && ` to any other step.',
          message: '`npm run lint` in packages/docs reads the build of @demo/kit, as its turbo.json says, but nothing rebuilds a stale one before it, so it reads the package as it was last built.',
          subject: 'packages/docs lint @demo/kit',
        },
      ]);
    });
  });

  it.effect("reports a kit's own script that reads its own build, but not the build itself", () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(STALE_BUILDS_CONSTRUCTOR, {
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'packages/kit/package.json': {
          name: '@demo/kit',
          scripts: {
            build: 'node tooling/pack/build.ts',
            pretest: 'node tooling/pack/build-if-stale.ts',
            test: 'vp test',
            typecheck: 'tsc',
          },
        },
        'packages/kit/tooling/pack/build-if-stale.ts': 'export {};\n',
        'packages/kit/turbo.json': '{ "tasks": { "test": { "dependsOn": ["build"] }, "typecheck": { "dependsOn": ["$TURBO_EXTENDS$", "build"] } } }',
      });

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('stale-builds'),
          fix: 'Give packages/kit/package.json a `pretypecheck` script that runs `node tooling/pack/build-if-stale.ts`, joined with ` && ` to any other step.',
          message: '`npm run typecheck` in packages/kit reads the build of @demo/kit, as its turbo.json says, but nothing rebuilds a stale one before it, so it reads the package as it was last built.',
          subject: 'packages/kit typecheck @demo/kit',
        },
      ]);
    });
  });

  it.effect("reports a script whose step rebuilds a stale kit where the turbo.json does not say that it reads the kit's build", () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(STALE_BUILDS_CONSTRUCTOR, {
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'packages/docs/package.json': {
          name: '@demo/docs',
          scripts: {
            pretypecheck: KIT_STEP,
            typecheck: 'tsc',
          },
        },
        'packages/docs/turbo.json': '{ "tasks": { "typecheck": { "dependsOn": ["$TURBO_EXTENDS$"] } } }',
        'packages/kit/package.json': {
          name: '@demo/kit',
          scripts: {
            pretest: 'node tooling/pack/build-if-stale.ts',
            test: 'vp test',
          },
        },
        'packages/kit/tooling/pack/build-if-stale.ts': 'export {};\n',
        'packages/kit/turbo.json': '{ "tags": ["tooling"] }',
      });

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('stale-builds'),
          fix: 'Name `@demo/kit#build` in the `dependsOn` of `typecheck` in packages/docs/turbo.json, or drop the step from `pretypecheck` in packages/docs/package.json where `npm run typecheck` does not read that build.',
          message: '`npm run typecheck` in packages/docs rebuilds a stale @demo/kit first, but its turbo.json does not say that `typecheck` reads that build, so turbo does not build it first, and the step builds it inside the task instead.',
          subject: 'packages/docs typecheck @demo/kit',
        },
        {
          entry: CheckIdSchema.make('stale-builds'),
          fix: 'Name `build` in the `dependsOn` of `test` in packages/kit/turbo.json, or drop the step from `pretest` in packages/kit/package.json where `npm run test` does not read that build.',
          message: '`npm run test` in packages/kit rebuilds a stale @demo/kit first, but its turbo.json does not say that `test` reads that build, so turbo does not build it first, and the step builds it inside the task instead.',
          subject: 'packages/kit test @demo/kit',
        },
      ]);
    });
  });

  it.effect("reports a script that reads a kit's build through the tasks of its own package, which may wait for each other", () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(
        STALE_BUILDS_CONSTRUCTOR,
        repositoryWith({
          scripts: {
            test: 'vp test',
          },
          turbo: '{ "tasks": { "build": { "dependsOn": ["generate"] }, "generate": { "dependsOn": ["build", "@demo/kit#build"] }, "test": { "dependsOn": ["build"] } } }',
        }),
      );

      assert.deepStrictEqual(
        Array.map(violations, ({ subject }) => {
          return subject;
        }),
        ['packages/docs test @demo/kit'],
      );
    });
  });

  it.effect("reports a build and a development server that read a kit's build with no step before them", () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(
        STALE_BUILDS_CONSTRUCTOR,
        repositoryWith({
          scripts: {
            build: 'react-router build',
            dev: 'react-router dev',
          },
          turbo: '{ "tasks": { "build": { "dependsOn": ["@demo/kit#build"] }, "dev": { "dependsOn": ["@demo/kit#build"] } } }',
        }),
      );

      assert.deepStrictEqual(
        Array.map(violations, ({ subject }) => {
          return subject;
        }),
        ['packages/docs build @demo/kit', 'packages/docs dev @demo/kit'],
      );
    });
  });

  it.effect("reports a step before a kit's own build, and one in a package without a turbo.json", () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(STALE_BUILDS_CONSTRUCTOR, {
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'packages/docs/package.json': {
          name: '@demo/docs',
          scripts: {
            lint: 'house-lint',
            prelint: KIT_STEP,
          },
        },
        'packages/kit/package.json': {
          name: '@demo/kit',
          scripts: {
            build: 'node tooling/pack/build.ts',
            prebuild: 'node tooling/pack/build-if-stale.ts',
          },
        },
        'packages/kit/tooling/pack/build-if-stale.ts': 'export {};\n',
        'packages/kit/turbo.json': '{ "tags": ["tooling"] }',
      });

      assert.deepStrictEqual(
        Array.map(violations, ({ fix, subject }) => {
          return {
            fix,
            subject,
          };
        }),
        [
          {
            fix: 'Name `@demo/kit#build` in the `dependsOn` of `lint` in packages/docs/turbo.json, or drop the step from `prelint` in packages/docs/package.json where `npm run lint` does not read that build.',
            subject: 'packages/docs lint @demo/kit',
          },
          {
            fix: 'Drop the step from `prebuild` in packages/kit/package.json: `npm run build` makes that build itself.',
            subject: 'packages/kit build @demo/kit',
          },
        ],
      );
    });
  });

  it.effect('passes a step among others, the build of a package without such a step, and a task that is no script of the package', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(
        STALE_BUILDS_CONSTRUCTOR,
        repositoryWith({
          scripts: {
            lint: 'house-lint',
            pretest: `node prepare.ts && ${KIT_STEP}`,
            test: 'vp test',
          },
          turbo: '{ "tasks": { "lint": { "dependsOn": ["@demo/library#build", "build"] }, "test": { "dependsOn": ["@demo/kit#build"] }, "typecheck": { "dependsOn": ["@demo/kit#build"] } } }',
        }),
      );

      assert.deepStrictEqual(violations, []);
    });
  });

  it.effect('reports a turbo.json it cannot read', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(
        STALE_BUILDS_CONSTRUCTOR,
        repositoryWith({
          scripts: {
            lint: 'house-lint',
          },
          turbo: '{ "tasks": { /* the kit first */ } }',
        }),
      );

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('stale-builds'),
          fix: 'Write packages/docs/turbo.json as plain JSON, with the tasks each task waits for as the list `dependsOn`, and what a comment would say in the `description` of its task.',
          message: 'packages/docs/turbo.json is not plain JSON that lists what its tasks wait for, so the builds they read are not known.',
          subject: 'packages/docs/turbo.json',
        },
      ]);
    });
  });
});
