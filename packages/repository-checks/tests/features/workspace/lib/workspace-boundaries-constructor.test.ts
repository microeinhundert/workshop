import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, Record, Struct, Tuple } from 'effect';

import { WORKSPACE_BOUNDARIES_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-boundaries-constructor.ts';
import { newViolations } from '#tests/helpers/new-violations.ts';

/**
 * The manifest fields of a package of the fixture: its boundary and its dependencies by kind.
 */
type PackageFields = { readonly [Field in string]: string | { readonly [Dependency in string]: string } };

/**
 * A repository with a package per entry, `@demo/<name>` in `packages/<name>` with the given manifest fields.
 */
const repositoryOf = (packages: { readonly [Name in string]: PackageFields }) => {
  const manifests = Record.mapEntries(packages, (fields, name) => {
    return Tuple.make(`packages/${name}/package.json`, {
      name: `@demo/${name}`,
      ...fields,
    });
  });

  return {
    ...manifests,
    'package.json': {
      name: 'root',
      workspaces: ['packages/*'],
    },
  };
};

/**
 * A package of each boundary, which depends on nothing.
 */
const ONE_OF_EACH = {
  app: {
    boundary: 'app',
  },
  artifact: {
    boundary: 'artifact',
  },
  config: {
    boundary: 'config',
  },
  library: {
    boundary: 'library',
  },
  tooling: {
    boundary: 'tooling',
  },
};

layer(NodeServices.layer)('Workspace boundaries', (it) => {
  it.effect.each([
    {
      boundary: 'app',
      refused: ['artifact', 'tooling'],
    },
    {
      boundary: 'artifact',
      refused: ['app', 'artifact'],
    },
    {
      boundary: 'config',
      refused: ['app', 'artifact', 'library', 'tooling'],
    },
    {
      boundary: 'library',
      refused: ['app', 'artifact', 'tooling'],
    },
    {
      boundary: 'tooling',
      refused: ['app', 'artifact'],
    },
  ])('refuses $boundary packages that depend on $refused', ({ boundary, refused }) => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(
        WORKSPACE_BOUNDARIES_CONSTRUCTOR,
        repositoryOf({
          ...ONE_OF_EACH,
          subject: {
            boundary,
            dependencies: {
              '@demo/app': '*',
              '@demo/artifact': '*',
              '@demo/config': '*',
              '@demo/library': '*',
              '@demo/tooling': '*',
              effect: '4.0.0',
            },
          },
        }),
      );

      assert.deepStrictEqual(
        Array.map(violations, Struct.get('subject')),
        Array.map(refused, (name) => {
          return `packages/subject @demo/${name}`;
        }),
      );
    });
  });

  it.effect('names the two packages, their boundaries and what the first may depend on', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(
        WORKSPACE_BOUNDARIES_CONSTRUCTOR,
        repositoryOf({
          kit: {
            boundary: 'tooling',
          },
          palette: {
            boundary: 'library',
            devDependencies: {
              '@demo/kit': '*',
            },
          },
        }),
      );

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('workspace-boundaries'),
          fix: 'Remove @demo/kit from packages/palette/package.json, or move what both packages need into one with a boundary of `config`, `library`.',
          message: '@demo/palette has the boundary `library`, which may depend on `config`, `library` alone, devDependencies included, but it depends on @demo/kit, which has the boundary `tooling`.',
          subject: 'packages/palette @demo/kit',
        },
      ]);
    });
  });

  it.effect.each([
    {
      fields: {},
      title: 'no boundary',
    },
    {
      fields: {
        boundary: 'service',
      },
      title: 'an unknown boundary',
    },
  ])('reports a package with $title', ({ fields }) => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(
        WORKSPACE_BOUNDARIES_CONSTRUCTOR,
        repositoryOf({
          palette: fields,
        }),
      );

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('workspace-boundaries'),
          fix: 'Give packages/palette/package.json the `boundary` that says what the package is, one of `app`, `artifact`, `config`, `library`, `tooling` (docs/agents/repository-structure.md).',
          message: 'packages/palette/package.json names no known `boundary`, so nothing says which packages it may depend on and which may depend on it.',
          subject: 'packages/palette',
        },
      ]);
    });
  });
});
