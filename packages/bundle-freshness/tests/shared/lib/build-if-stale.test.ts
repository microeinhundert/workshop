import { assert, layer } from '@effect/vitest';
import { printedBy, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { ConfigProvider, Effect, FileSystem, Layer, Path, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { buildIfStale } from '#src/shared/lib/build-if-stale.ts';
import { SOURCE_HASHES_FILE, sourceHashes } from '#src/shared/lib/bundle-hashes.ts';
import { ENSURE_BUILT_SERVICES, STAGED_CONFIG } from '#tests/helpers/staged-package.ts';

/**
 * A package with two source files and a bundle built from them, the hashes of what it was built from beside it.
 */
const builtPackage = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'dist/cli.mjs': '',
    // A repository root of its own, since the pretest step finds the workspaces of the repository it sits in.
    'package.json': '{"workspaces": ["packages/*"]}\n',
    'src/app/cli.ts': 'export {};\n',
    'src/app/rule.ts': 'export {};\n',
  });

  const hashes = yield* sourceHashes(root, STAGED_CONFIG.ownSources);
  yield* fileSystem.writeFileString(path.join(root, SOURCE_HASHES_FILE), hashes);

  return root;
});

/**
 * The variables a run reads, by name.
 */
type Environment = { readonly [Key in string]: string };

/**
 * The environment npm gives a `prelint` step of `@acme/atlas-site`, the no-build variable read as false.
 */
const PRELINT_OF_A_SITE = {
  BUNDLE_FRESHNESS_TEST_NO_BUILD: 'false',
  npm_lifecycle_event: 'prelint',
  npm_package_name: '@acme/atlas-site',
};

/**
 * The line the pretest step of the package at `root` prints, with a build that does nothing, run in `env` (the
 * environment of a `prelint` step of that site unless given).
 */
const pretestLine = Effect.fn('pretestLine')(function* (root: string, env: Environment = PRELINT_OF_A_SITE) {
  // The console is shared by the block's tests, so only the lines this run adds are its own.
  const printed = yield* printedBy(
    buildIfStale(STAGED_CONFIG, {
      build: {
        args: [],
        command: 'true',
      },
      name: 'stand-in',
      packageRoot: root,
    }).pipe(
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromEnv({
          env,
        }),
      ),
    ),
  );

  return printed.logText;
});

layer(Layer.merge(ENSURE_BUILT_SERVICES, TestConsole.layer), {
  excludeTestServices: true,
})('A pretest build of a stale bundle', (it) => {
  it.effect.each([
    {
      reader: "@acme/atlas-site's lint, which reads the kit's types",
      step: 'prelint',
    },
    {
      reader: "@acme/atlas-site's typecheck, which reads the kit's types",
      step: 'pretypecheck',
    },
    {
      reader: "@acme/atlas-site's test, which runs against the kit's build",
      step: 'pretest',
    },
    {
      reader: "@acme/atlas-site's test:coverage, which runs against the kit's build",
      step: 'pretest:coverage',
    },
    {
      reader: "@acme/atlas-site's dev, which reads the kit's build",
      step: 'predev',
    },
  ])('names the kit, the script that waits for it, what that script needs it for and the source that differs, in a $step step', ({ reader, step }) => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;
      yield* writeFiles(root, {
        'src/app/rule.ts': 'export const changed = 1;\n',
      });

      const line = yield* pretestLine(root, {
        ...PRELINT_OF_A_SITE,
        npm_lifecycle_event: step,
      });

      assert.strictEqual(line, `stand-in: building the kit before ${reader}: src/app/rule.ts differs from what dist/cli.mjs was built from.`);
    });
  });

  it.effect('names only the script that waits for it where npm names no package', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;
      yield* writeFiles(root, {
        'src/app/rule.ts': 'export const changed = 1;\n',
      });

      const line = yield* pretestLine(root, {
        BUNDLE_FRESHNESS_TEST_NO_BUILD: 'false',
        npm_lifecycle_event: 'test',
      });

      assert.isTrue(String.startsWith(line, "stand-in: building the kit before test, which runs against the kit's build: "));
    });
  });

  it.effect.each<{
    readonly how: string;
    readonly started: Environment;
  }>([
    {
      how: 'without npm',
      started: {},
    },
    {
      how: 'by npx, which npm reports as a script of that name',
      started: {
        npm_lifecycle_event: 'npx',
        npm_package_name: '@acme/atlas-site',
      },
    },
  ])('names no script in a run started $how', ({ started }) => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;
      yield* writeFiles(root, {
        'src/app/rule.ts': 'export const changed = 1;\n',
      });

      const line = yield* pretestLine(root, {
        BUNDLE_FRESHNESS_TEST_NO_BUILD: 'false',
        ...started,
      });

      assert.isTrue(String.startsWith(line, "stand-in: building the kit before this run, which reads the kit's build: "));
    });
  });

  it.effect('says that a kit without a build is not built', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* builtPackage;
      yield* fileSystem.remove(path.join(root, 'dist', 'cli.mjs'));

      const line = yield* pretestLine(root);

      assert.strictEqual(line, "stand-in: building the kit before @acme/atlas-site's lint, which reads the kit's types: dist/cli.mjs is not built.");
    });
  });

  it.effect('names a source added since the build', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;
      yield* writeFiles(root, {
        'src/app/added.ts': 'export {};\n',
      });

      const line = yield* pretestLine(root);

      assert.include(line, 'src/app/added.ts differs');
    });
  });

  it.effect('names a source removed since the build', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* builtPackage;
      yield* fileSystem.remove(path.join(root, 'src', 'app', 'rule.ts'));

      const line = yield* pretestLine(root);

      assert.include(line, 'src/app/rule.ts differs');
    });
  });

  it.effect('prints nothing where the bundle is current', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;

      const line = yield* pretestLine(root);

      assert.strictEqual(line, '');
    });
  });
});
