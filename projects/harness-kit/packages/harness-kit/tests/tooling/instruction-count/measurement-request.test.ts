import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Exit, FileSystem, Option, Path, Struct } from 'effect';

import { prepareBuilds } from '#tooling/instruction-count/hook-builds.ts';
import { BuildSource, labelOf, requestOf } from '#tooling/instruction-count/measurement-request.ts';

/**
 * Two built `dist` folders, as a copy of the package's own made to try a change by hand leaves them: each with a
 * bundled bin of its own.
 */
const twoDistFolders = Effect.gen(function* () {
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'patched/dist/cli.mjs': '// patched\n',
    'unpatched/dist/cli.mjs': '// unpatched\n',
  });

  return {
    patched: path.join(root, 'patched', 'dist'),
    root,
    unpatched: path.join(root, 'unpatched', 'dist'),
  };
});

/**
 * The working tree, which the measurement builds in place unless the command line names the build after the change.
 */
const WORKING_TREE: BuildSource = BuildSource.WorkingTree();

layer(NodeServices.layer)('Measurement request', (it) => {
  it.effect('compares HEAD with the working tree over five runs when the command line names nothing', () => {
    return Effect.gen(function* () {
      const request = yield* requestOf([]);

      assert.deepStrictEqual(request, {
        after: WORKING_TREE,
        before: BuildSource.Revision({
          revision: 'HEAD',
        }),
        runs: 5,
      });
    });
  });

  it.effect('takes a revision and the runs the --runs option gives', () => {
    return Effect.gen(function* () {
      const request = yield* requestOf(['main', '--runs', '2']);

      assert.deepStrictEqual(request, {
        after: WORKING_TREE,
        before: BuildSource.Revision({
          revision: 'main',
        }),
        runs: 2,
      });
    });
  });

  it.effect('compares two built dist folders, named relative to the folder the script runs in', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { patched, unpatched } = yield* twoDistFolders;

      const request = yield* requestOf(['--runs=3', unpatched, path.relative(path.resolve(), patched)]);

      assert.deepStrictEqual(request, {
        after: BuildSource.DistFolder({
          folder: patched,
        }),
        before: BuildSource.DistFolder({
          folder: unpatched,
        }),
        runs: 3,
      });
    });
  });

  it.effect('takes an all-digit word for a revision, such as a short sha, not for the runs', () => {
    return Effect.gen(function* () {
      const request = yield* requestOf(['1234567', '89abcde']);

      assert.deepStrictEqual(request, {
        after: BuildSource.Revision({
          revision: '89abcde',
        }),
        before: BuildSource.Revision({
          revision: '1234567',
        }),
        runs: 5,
      });
    });
  });

  it.effect('refuses a --runs option without a whole number above 0', () => {
    return Effect.gen(function* () {
      const missing = yield* Effect.exit(requestOf(['HEAD', '--runs']));
      const zero = yield* Effect.exit(requestOf(['--runs', '0']));
      const fraction = yield* Effect.exit(requestOf(['--runs=1.5']));
      const hexadecimal = yield* Effect.exit(requestOf(['--runs', '0x3']));
      const exponent = yield* Effect.exit(requestOf(['--runs=1e1']));

      assert.match(String(missing), /--runs takes a whole number above 0, but the command line gives none/u);
      assert.match(String(zero), /--runs takes a whole number above 0, but the command line gives 0/u);
      assert.match(String(fraction), /--runs takes a whole number above 0, but the command line gives 1\.5/u);
      assert.match(String(hexadecimal), /--runs takes a whole number above 0, but the command line gives 0x3/u);
      assert.match(String(exponent), /--runs takes a whole number above 0, but the command line gives 1e1/u);
    });
  });

  it.effect('compares a revision with a built dist folder', () => {
    return Effect.gen(function* () {
      const { patched } = yield* twoDistFolders;

      const request = yield* requestOf(['HEAD~1', patched]);

      assert.deepStrictEqual(request, {
        after: BuildSource.DistFolder({
          folder: patched,
        }),
        before: BuildSource.Revision({
          revision: 'HEAD~1',
        }),
        runs: 5,
      });
    });
  });

  it.effect('fails on a path it cannot read instead of taking it for a revision', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { root } = yield* twoDistFolders;
      const looping = path.join(root, 'looping');
      yield* fileSystem.symlink(looping, looping);

      const unreadable = yield* Effect.exit(requestOf([looping]));

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(unreadable), Struct.get('_tag')), Option.some('MeasurementFailed'));
      assert.match(String(unreadable), /could not tell whether .*looping is a dist folder or a revision/u);
    });
  });

  it.effect('refuses a folder that holds no bundled bin, and a third build', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { patched, root, unpatched } = yield* twoDistFolders;

      const unbuilt = yield* Effect.exit(requestOf([path.join(root, 'patched'), patched]));
      const third = yield* Effect.exit(requestOf([unpatched, patched, 'HEAD']));

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(unbuilt), Struct.get('_tag')), Option.some('MeasurementFailed'));
      assert.match(String(unbuilt), /holds no cli\.mjs, so it is not a built dist folder/u);
      assert.deepStrictEqual(Option.map(Exit.findErrorOption(third), Struct.get('_tag')), Option.some('MeasurementFailed'));
      assert.match(String(third), /compares two builds, but the command line names 3: /u);
    });
  });

  it('labels each build by what it was built from', () => {
    assert.strictEqual(labelOf(WORKING_TREE), 'working tree');
    assert.strictEqual(
      labelOf(
        BuildSource.Revision({
          revision: 'HEAD',
        }),
      ),
      'HEAD',
    );
    assert.strictEqual(
      labelOf(
        BuildSource.DistFolder({
          folder: '/tmp/patched/dist',
        }),
      ),
      '/tmp/patched/dist',
    );
  });

  it.effect('runs the hooks of two dist folders as they are, each from a project that loads its own build', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { patched, unpatched } = yield* twoDistFolders;
      const scratch = yield* fileSystem.makeTempDirectoryScoped();

      const [before, after] = yield* prepareBuilds(
        {
          after: BuildSource.DistFolder({
            folder: patched,
          }),
          before: BuildSource.DistFolder({
            folder: unpatched,
          }),
          runs: 1,
        },
        scratch,
      );

      const beforeBin = yield* fileSystem.readFileString(path.join(before.packageRoot, 'dist', 'cli.mjs'));
      const afterBin = yield* fileSystem.readFileString(path.join(after.packageRoot, 'dist', 'cli.mjs'));
      const linkedBin = yield* fileSystem.readFileString(path.join(after.project, 'node_modules', '@microeinhundert', 'harness-kit', 'dist', 'cli.mjs'));
      const manifest = yield* fileSystem.readFileString(path.join(after.packageRoot, 'package.json'));
      const configured = yield* fileSystem.exists(path.join(after.project, 'harness.config.ts'));

      assert.deepStrictEqual([before.name, after.name], ['before', 'after']);
      assert.deepStrictEqual([beforeBin, afterBin, linkedBin], ['// unpatched\n', '// patched\n', '// patched\n']);
      assert.match(manifest, /"name": "@microeinhundert\/harness-kit"/u);
      assert.strictEqual(configured, true);
    });
  });
});
