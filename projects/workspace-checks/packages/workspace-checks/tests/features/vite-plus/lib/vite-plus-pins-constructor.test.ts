import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, type Schema } from 'effect';

import { CheckIdSchema } from '#src/features/check/model/check.ts';
import { type FileTree, temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';
import { runConfig } from '#src/features/testing/lib/test-runs.ts';

/**
 * The `vite` alias the installed vite-plus of the fixtures pins.
 */
const VITE_ALIAS = 'npm:@voidzero-dev/vite-plus-core@8.4.0';

/**
 * The installed vite-plus's manifest, with the pins of its companions.
 */
const VITE_PLUS_MANIFEST = {
  dependencies: {
    vite: VITE_ALIAS,
    vitest: '5.1.2',
  },
  name: 'vite-plus',
};

/**
 * A configuration that places `vite-plus-pins` with the given options.
 */
const pinsConfig = (options: Schema.Json = {}) => {
  return {
    checks: [
      {
        id: 'pins',
        options,
        use: 'vite-plus-pins',
      },
    ],
  };
};

/**
 * The Violations `vite-plus-pins` finds in a repository whose root manifest declares the given overrides and whose
 * one workspace, `packages/a`, the given development dependencies, besides the given files.
 */
const pinFindings = Effect.fnUntraced(function* (overrides: Schema.Json, devDependencies: Schema.Json, files: FileTree = {}) {
  const root = yield* temporaryRepository({
    'node_modules/vite-plus/package.json': VITE_PLUS_MANIFEST,
    'package.json': {
      name: 'root',
      overrides,
      workspaces: ['packages/*'],
    },
    'packages/a/package.json': {
      devDependencies,
      name: 'a',
    },
    'workspace-checks.config.json': pinsConfig(),
    ...files,
  });

  const run = yield* runConfig(root);

  return run.newViolations;
});

layer(NodeServices.layer)('vite-plus-pins', (it) => {
  it.effect('finds nothing when every manifest holds what the installed vite-plus pins', () => {
    return Effect.gen(function* () {
      const violations = yield* pinFindings(VITE_PLUS_MANIFEST.dependencies, {
        '@vitest/coverage-v8': '5.1.2',
        vite: VITE_ALIAS,
      });

      assert.deepStrictEqual(violations, []);
    });
  });

  it.effect('reports a workspace whose coverage provider differs, naming the spec to set', () => {
    return Effect.gen(function* () {
      const violations = yield* pinFindings(VITE_PLUS_MANIFEST.dependencies, {
        '@vitest/coverage-v8': '5.2.0',
      });

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('pins'),
          fix: 'Set devDependencies["@vitest/coverage-v8"] in packages/a/package.json to "5.1.2".',
          message: 'packages/a/package.json: devDependencies["@vitest/coverage-v8"] is "5.2.0", but the installed vite-plus pins "5.1.2".',
          subject: 'packages/a/package.json: devDependencies["@vitest/coverage-v8"]',
        },
      ]);
    });
  });

  it.effect('reports a root that overrides neither `vite` nor `vitest`', () => {
    return Effect.gen(function* () {
      const violations = yield* pinFindings({}, {});

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('pins'),
          fix: `Set overrides["vite"] in package.json to "${VITE_ALIAS}".`,
          message: `package.json: overrides["vite"] is missing, but the installed vite-plus pins "${VITE_ALIAS}".`,
          subject: 'package.json: overrides["vite"]',
        },
        {
          entry: CheckIdSchema.make('pins'),
          fix: 'Set overrides["vitest"] in package.json to "5.1.2".',
          message: 'package.json: overrides["vitest"] is missing, but the installed vite-plus pins "5.1.2".',
          subject: 'package.json: overrides["vitest"]',
        },
      ]);
    });
  });

  it.effect('reports a repository whose vite-plus is not installed, naming the install', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'workspace-checks.config.json': pinsConfig(),
      });

      const run = yield* runConfig(root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('pins'),
          fix: `Install the repository's dependencies: \`npm ci --prefix ${root}\`.`,
          message: 'node_modules/vite-plus/package.json is not there, so the pins of the installed vite-plus cannot be read: the dependencies are not installed.',
          subject: 'node_modules/vite-plus/package.json',
        },
      ]);
    });
  });

  it.effect('reads a ./ path of an extended configuration from its own folder', () => {
    return Effect.gen(function* () {
      const violations = yield* pinFindings(
        VITE_PLUS_MANIFEST.dependencies,
        {},
        {
          'vendor/checks.json': pinsConfig({
            vitePlus: './vite-plus/package.json',
          }),
          'vendor/vite-plus/package.json': {
            ...VITE_PLUS_MANIFEST,
            dependencies: {
              ...VITE_PLUS_MANIFEST.dependencies,
              vitest: '5.3.0',
            },
          },
          'workspace-checks.config.json': {
            checks: [],
            extend: './vendor/checks.json',
          },
        },
      );

      assert.deepStrictEqual(
        Array.map(violations, (violation) => {
          return violation.subject;
        }),
        ['package.json: overrides["vitest"]'],
      );
    });
  });

  it.effect('reads the pins from the vite-plus manifest its options name', () => {
    return Effect.gen(function* () {
      const violations = yield* pinFindings(
        VITE_PLUS_MANIFEST.dependencies,
        {},
        {
          'vendor/vite-plus/package.json': {
            ...VITE_PLUS_MANIFEST,
            dependencies: {
              ...VITE_PLUS_MANIFEST.dependencies,
              vitest: '5.3.0',
            },
          },
          'workspace-checks.config.json': pinsConfig({
            vitePlus: 'vendor/vite-plus/package.json',
          }),
        },
      );

      assert.deepStrictEqual(
        Array.map(violations, (violation) => {
          return violation.subject;
        }),
        ['package.json: overrides["vitest"]'],
      );
    });
  });
});
