import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect } from 'effect';

import { STALE_BUILDS_CONSTRUCTOR } from '#src/features/workspace/lib/stale-builds-constructor.ts';
import { newViolations } from '#tests/helpers/new-violations.ts';

/**
 * The scripts of a manifest, by name.
 */
type Scripts = { readonly [Name in string]: string };

/**
 * The step that builds the kit of the fixture, from another package.
 */
const KIT_STEP = 'vp run --no-cache @demo/kit#build-if-stale';

/**
 * The kit's own step, before its own scripts.
 */
const OWN_STEP = 'vp run --no-cache build-if-stale';

/**
 * A repository with a kit that builds itself where it is stale and has the given further scripts,
 * a library that has no such step, and a docs app that depends on both and has the given scripts.
 */
const repositoryWith = ({ docs, kit = {} }: { readonly docs: Scripts; readonly kit?: Scripts }) => {
  return {
    'package.json': {
      name: 'root',
      workspaces: ['packages/*'],
    },
    'packages/docs/package.json': {
      dependencies: {
        '@demo/library': '*',
      },
      devDependencies: {
        '@demo/kit': '*',
      },
      name: '@demo/docs',
      scripts: docs,
    },
    'packages/kit/package.json': {
      name: '@demo/kit',
      scripts: {
        'build-if-stale': 'node tooling/pack/build-if-stale.ts',
        ...kit,
      },
    },
    'packages/library/package.json': {
      name: '@demo/library',
      scripts: {
        build: 'vp pack',
        lint: 'house-lint',
      },
    },
  };
};

layer(NodeServices.layer)('Stale builds', (it) => {
  it.effect('reports a script of a package that depends on a kit with no step before it that rebuilds a stale one', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(
        STALE_BUILDS_CONSTRUCTOR,
        repositoryWith({
          docs: {
            lint: 'house-lint',
            pretypecheck: KIT_STEP,
            typecheck: 'tsc',
          },
        }),
      );

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('stale-builds'),
          fix: 'Give packages/docs/package.json a `prelint` script that runs `vp run --no-cache @demo/kit#build-if-stale`, joined with ` && ` to any other step.',
          message: '`lint` in packages/docs reads the build of @demo/kit, but nothing rebuilds a stale one before it, so it reads the package as it was last built.',
          subject: 'packages/docs lint @demo/kit',
        },
      ]);
    });
  });

  it.effect("reports a kit's own scripts that read its own build, but not the build itself", () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(
        STALE_BUILDS_CONSTRUCTOR,
        repositoryWith({
          docs: {},
          kit: {
            build: 'node tooling/pack/build.ts',
            pretest: OWN_STEP,
            test: 'vp test',
            'test:coverage': 'vp test',
          },
        }),
      );

      assert.deepStrictEqual(
        Array.map(violations, ({ fix, subject }) => {
          return {
            fix,
            subject,
          };
        }),
        [
          {
            fix: 'Give packages/kit/package.json a `pretest:coverage` script that runs `vp run --no-cache build-if-stale`, joined with ` && ` to any other step.',
            subject: 'packages/kit test:coverage @demo/kit',
          },
        ],
      );
    });
  });

  it.effect('passes a step among others, and one before a script that need not read a build', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(
        STALE_BUILDS_CONSTRUCTOR,
        repositoryWith({
          docs: {
            build: 'react-router build',
            prebuild: KIT_STEP,
            pretest: `node prepare.ts && ${KIT_STEP}`,
            test: 'vp test',
          },
        }),
      );

      assert.deepStrictEqual(violations, []);
    });
  });
});
