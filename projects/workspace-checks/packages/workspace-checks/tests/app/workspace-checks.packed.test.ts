import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess, unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, FileSystem, Path, pipe, Record, Schema, String } from 'effect';
import { Url } from 'effect/http';
import { ChildProcess } from 'effect/process';

import manifest from '#package.json' with { type: 'json' };
import { temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';
import { packageRoot } from '#tests/helpers/bundled-bin.ts';

/**
 * How long the case may run: a build, packing, an install that may fetch Effect into a cold npm cache and three runs of
 * Node.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(3));

/**
 * The files the tarball holds beside the build: the manifest, the committed stand-in bin, the README, the license and
 * the changelog.
 */
const PACKED_SOURCES = ['CHANGELOG.md', 'LICENSE', 'README.md', 'bin/workspace-checks.mjs', 'package.json'];

/**
 * The build's entries the published package names (its bin and its exports), each of which the tarball must hold.
 */
const PACKED_ENTRIES = ['dist/cli.mjs', 'dist/effect.d.mts', 'dist/effect.mjs', 'dist/testing.d.mts', 'dist/testing.mjs', 'dist/workspace-checks.d.mts', 'dist/workspace-checks.mjs'];

/**
 * The tarball `npm pack` writes for the package.
 */
const TARBALL = /^microeinhundert-workspace-checks-\d+\.\d+\.\d+\.tgz$/u;

/**
 * What `npm pack --json` prints, as far as the test reads it: the path of every file of each tarball.
 */
const decodePackReport = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Array(
      Schema.Struct({
        files: Schema.Array(
          Schema.Struct({
            path: Schema.String,
          }),
        ),
      }),
    ),
  ),
);

/**
 * A configuration as another repository writes it against the installed package: `defineConfig` from the package
 * itself, a Check written in code with Effect from its `./effect`, which reports a tracked `.env`, and the built-in
 * `broken-link`.
 */
const CONFIG = unindent`
  import { defineConfig } from '@microeinhundert/workspace-checks';
  import { Effect } from '@microeinhundert/workspace-checks/effect';

  export default defineConfig({
    checks: [
      {
        id: 'secrets',
        run: (context) => {
          return Effect.succeed(context.trackedPaths.includes('.env') ? [{ fix: 'Delete .env.', message: '.env is tracked.', subject: '.env' }] : []);
        },
      },
      { id: 'links', use: 'broken-link' },
    ],
  });
`;

/**
 * The root manifest of the repository the package is installed into, which declares no workspaces.
 */
const PROJECT_MANIFEST = {
  name: 'fixture',
  private: true,
  type: 'module',
  workspaces: [],
};

/**
 * The specifier another repository imports a published entry by: the package itself for `.`, every other entry as a
 * subpath under its name.
 */
const specifierOf = (entry: string) => {
  return pipe(entry, String.replace(/^\./u, manifest.name));
};

/**
 * The specifier of every entry the manifest exports.
 */
const SPECIFIERS = pipe(manifest.exports, Record.keys, Array.map(specifierOf));

/**
 * A module of the other repository that imports every published entry and prints how many exports each specifier
 * loads.
 */
const entriesModule = (specifiers: readonly string[]) => {
  const imports = Array.map(specifiers, (specifier, index) => {
    return `import * as entry${index} from '${specifier}';`;
  });

  const counts = Array.map(specifiers, (specifier, index) => {
    return `  '${specifier}': Object.keys(entry${index}).length,`;
  });

  return Array.join([...imports, '', 'console.log(JSON.stringify({', ...counts, '}));', ''], '\n');
};

/**
 * What the entries module prints: the number of exports each specifier loads.
 */
const decodeExportCounts = Schema.decodeEffect(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Finite)));

/**
 * Runs a command in the given folder and returns its exit code and what it wrote; its standard input is empty, and it
 * runs without the coverage of the test run, which would make Node write a report of its own.
 */
const runIn = (folder: string, command: string, args: readonly string[]) => {
  return runProcess(
    ChildProcess.make(command, args, {
      cwd: folder,
      env: {
        NODE_V8_COVERAGE: undefined,
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
};

/**
 * The folder of a package installed in the repository, found from its manifest.
 */
const installedFolder = Effect.fnUntraced(function* (name: string) {
  const path = yield* Path.Path;
  const manifestUrl = yield* Effect.fromResult(Url.fromString(import.meta.resolve(`${name}/package.json`)));

  const manifestPath = yield* path.fromFileUrl(manifestUrl);

  return path.dirname(manifestPath);
});

/**
 * Copies the package's tracked files into a staging folder and builds the package afresh into its `dist/`, so that a
 * stale build cannot pass and the package's own `dist/` is left to its build task, then packs that folder into a
 * tarball in the given folder, which `files` of the manifest chooses from all of the package's files; returns the
 * tarball's path and the files it holds. Every path is given to npm explicitly, since `npm run` hands the
 * tests a `npm_config_prefix` that would otherwise point npm at the package.
 */
const packedTarball = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* packageRoot;
  const stage = yield* temporaryDirectory();
  const vitePlus = yield* installedFolder('vite-plus');

  const tracked = yield* runIn(root, 'git', ['ls-files', '-z', '.']);

  assert.strictEqual(tracked.exitCode, 0, tracked.stderr);

  const sources = Array.filter(String.split(tracked.stdout, '\0'), String.isNonEmpty);

  yield* Effect.forEach(
    sources,
    (file) => {
      const target = path.join(stage, file);

      return Effect.andThen(
        fileSystem.makeDirectory(path.dirname(target), {
          recursive: true,
        }),
        fileSystem.copyFile(path.join(root, file), target),
      );
    },
    {
      concurrency: 16,
    },
  );

  const build = yield* runIn(root, 'node', [path.join(vitePlus, 'bin', 'vp'), 'pack', '--out-dir', path.join(stage, 'dist')]);

  assert.strictEqual(build.exitCode, 0, build.stderr);

  const pack = yield* runIn(stage, 'npm', ['pack', stage, '--json', '--ignore-scripts', '--pack-destination', folder]);

  assert.strictEqual(pack.exitCode, 0, pack.stderr);

  const report = yield* decodePackReport(pack.stdout);
  const files = yield* fileSystem.readDirectory(folder);

  const tarballs = Array.filter(files, (file) => {
    return TARBALL.test(file);
  });

  assert.lengthOf(tarballs, 1);

  const packed = pipe(
    report,
    Array.flatMap((tarball) => {
      return tarball.files;
    }),
    Array.map((file) => {
      return file.path;
    }),
  );

  return {
    files: packed,
    tarball: path.join(folder, ...tarballs),
  };
});

/**
 * Whether a file of the tarball is a module of the build or its declarations.
 */
const isBuiltModule = (file: string): boolean => {
  if (!String.startsWith(file, 'dist/')) {
    return false;
  }

  return String.endsWith(file, '.mjs') || String.endsWith(file, '.d.mts');
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})('The packed package', (it) => {
  it.effect(
    'packs a fresh build into a tarball of the build, the bin, the manifest, the README, the license and the changelog, which installs into another repository that imports every published entry and runs the installed bin',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;
        const packFolder = yield* temporaryDirectory();
        const { files, tarball } = yield* packedTarball(packFolder);

        const strays = Array.filter(files, (file) => {
          return !isBuiltModule(file) && !Array.contains(PACKED_SOURCES, file);
        });

        const missing = Array.difference([...PACKED_SOURCES, ...PACKED_ENTRIES], files);

        assert.deepStrictEqual(strays, [], 'the tarball holds files the package does not publish');
        assert.deepStrictEqual(missing, [], 'the tarball lacks files the package publishes');

        const project = yield* temporaryRepository({
          '.env': 'TOKEN=1\n',
          '.gitignore': 'node_modules/\npackage-lock.json\n',
          'entries.ts': entriesModule(SPECIFIERS),
          'package.json': PROJECT_MANIFEST,
          'workspace-checks.config.ts': CONFIG,
        });

        const command = path.join(project, 'node_modules', '.bin', 'workspace-checks');
        const install = yield* runIn(project, 'npm', ['install', tarball, '--prefix', project, '--prefer-offline', '--no-audit', '--no-fund', '--no-save']);

        assert.strictEqual(install.exitCode, 0, install.stderr);

        const entries = yield* runIn(project, 'node', [path.join(project, 'entries.ts')]);
        const configCheck = yield* runIn(project, command, ['config', 'check']);
        const check = yield* runIn(project, command, ['check']);

        assert.strictEqual(entries.exitCode, 0, entries.stderr);

        const exportCounts = yield* decodeExportCounts(entries.stdout);

        const emptyEntries = Record.keys(
          Record.filter(exportCounts, (count) => {
            return count === 0;
          }),
        );

        assert.deepStrictEqual(Record.keys(exportCounts), SPECIFIERS);
        assert.include(Record.keys(exportCounts), `${manifest.name}/effect/encoding`, 'the Effect encoding modules are not published');
        assert.deepStrictEqual(emptyEntries, [], 'a published entry loads no export');
        assert.strictEqual(configCheck.exitCode, 0, configCheck.stderr);
        assert.include(configCheck.stdout, 'workspace-checks.config.ts loads, with 2 Checks: secrets, links.');
        assert.strictEqual(check.exitCode, 1, check.stderr);
        assert.include(check.stderr, '.env is tracked.');
      });
    },
    CASE_TIMEOUT,
  );
});
