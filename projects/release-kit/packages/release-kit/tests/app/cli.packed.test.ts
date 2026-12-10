import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess, unindent } from '@microeinhundert/effect-kit';
import { workspaceFolderList } from '@microeinhundert/oxlint-config/workspace-folders';
import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, FileSystem, Path, Record, Schema } from 'effect';
import { Url } from 'effect/http';
import { ChildProcess } from 'effect/process';

/**
 * How long the case may run: a build, packing, an install that may fetch the dependencies into a cold npm cache, a type
 * check and two runs of the bin.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(3));

/**
 * The package's folder, two folders above this file's folder.
 */
const PACKAGE_ROOT = ['..', '..'];

/**
 * The files of the package that `npm pack` reads beside the build: the manifest, the committed stand-in bin and the
 * changelog.
 */
const PACKED_SOURCES = ['package.json', 'bin/release-kit.mjs', 'CHANGELOG.md', 'workflow/release-kit.yml'];

/**
 * The tarball `npm pack` writes for the package.
 */
const TARBALL = /^microeinhundert-release-kit-\d+\.\d+\.\d+\.tgz$/u;

/**
 * The manifest of the project the package is installed into: one npm workspace that names its repository, as a Project's
 * target needs.
 */
const PROJECT_MANIFEST = {
  name: '@acme/widgets',
  private: true,
  repository: {
    type: 'git',
    url: 'git+https://github.com/acme/widgets.git',
  },
  type: 'module',
  version: '1.0.0',
};

/**
 * A Project's configuration as another project writes it against the installed package, through `defineConfig`. It
 * asks for a prerelease train, which `plan` refuses with its fix outside one, and holds a line the type check must
 * refuse, which fails the check when the declarations type nothing.
 */
const CONFIG = unindent`
  import { defineConfig, type ReleaseConfigInput } from '@microeinhundert/release-kit';

  // Never called: the type check alone reads it.
  export const mistake = (): ReleaseConfigInput => {
    // @ts-expect-error A lane's source is a release or a push, never a number.
    return { lanes: { prod: { approval: true, source: 1 } }, name: 'widgets', targets: [] };
  };

  export default defineConfig({
    lanes: {
      prod: { approval: true, source: 'release' },
    },
    name: 'widgets',
    prerelease: 'beta',
    targets: [{ kind: 'npm', tag: 'widgets@{version}', workspace: '@acme/widgets' }],
    verify: { workflow: 'ci.yml' },
  });
`;

/**
 * The project's TypeScript settings: Node's own module resolution, which reads the package's `exports`, with every
 * declaration checked, the package's own included, and Node's typings installed beside it.
 */
const TSCONFIG = unindent`
  {
    "compilerOptions": {
      "exactOptionalPropertyTypes": true,
      "lib": ["es2025"],
      "module": "nodenext",
      "noEmit": true,
      "skipLibCheck": false,
      "strict": true,
      "target": "es2025",
      "types": ["node"]
    },
    "include": ["release.config.ts"]
  }
`;

/**
 * How long a command the case runs may take to end once it is stopped before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * Runs a command in the given folder, outside GitHub Actions, and returns its exit code and what it wrote; its
 * standard input is empty.
 */
const runIn = (folder: string, command: string, args: readonly string[]) => {
  return runProcess(
    ChildProcess.make(command, args, {
      cwd: folder,
      env: {
        GITHUB_ACTIONS: undefined,
        GITHUB_OUTPUT: undefined,
        GITHUB_STEP_SUMMARY: undefined,
        NODE_V8_COVERAGE: undefined,
      },
      extendEnv: true,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );
};

/**
 * The folder of a package installed in the repository, found from its manifest.
 */
const installedFolder = Effect.fnUntraced(function* (name: string) {
  const path = yield* Path.Path;
  const manifest = yield* Effect.fromResult(Url.fromString(import.meta.resolve(`${name}/package.json`)));

  const manifestPath = yield* path.fromFileUrl(manifest);

  return path.dirname(manifestPath);
});

/**
 * A package manifest, reduced to its name and its runtime dependencies.
 */
const InstalledManifestSchema = Schema.Struct({
  dependencies: Schema.Record(Schema.String, Schema.String).pipe(Schema.optionalKey),
  name: Schema.String,
});

/**
 * Decodes a package manifest's text.
 */
const decodeInstalledManifest = Schema.decodeEffect(Schema.fromJsonString(InstalledManifestSchema));

/**
 * The names of the repository's workspace packages, which are not published but for the kits.
 */
const workspaceNames = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);
  const folders = yield* workspaceFolderList(root);

  return yield* Effect.forEach(
    folders,
    (folder) => {
      return Effect.map(Effect.flatMap(fileSystem.readFileString(path.join(root, folder, 'package.json')), decodeInstalledManifest), ({ name }) => {
        return name;
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Builds the package into a staging folder beside the files `npm pack` reads, so the package's own `dist/` is left to
 * its build task, and packs that folder into a tarball in the given folder; returns the tarball's path. Every path is
 * given to npm explicitly, since `npm run` hands the tests a `npm_config_prefix` that would otherwise point npm at the
 * package.
 */
const packedTarball = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, ...PACKAGE_ROOT);
  const stage = yield* temporaryDirectory();
  const vitePlus = yield* installedFolder('vite-plus');

  yield* fileSystem.makeDirectory(path.join(stage, 'bin'));
  yield* fileSystem.makeDirectory(path.join(stage, 'workflow'));

  yield* Effect.forEach(
    PACKED_SOURCES,
    (file) => {
      return fileSystem.copyFile(path.join(packageRoot, file), path.join(stage, file));
    },
    {
      concurrency: 'unbounded',
    },
  );

  const build = yield* runIn(packageRoot, 'node', [path.join(vitePlus, 'bin', 'vp'), 'pack', '--out-dir', path.join(stage, 'dist')]);

  assert.strictEqual(build.exitCode, 0, build.stderr);

  const pack = yield* runIn(stage, 'npm', ['pack', stage, '--ignore-scripts', '--pack-destination', folder]);
  const files = yield* fileSystem.readDirectory(folder);

  const tarballs = Array.filter(files, (file) => {
    return TARBALL.test(file);
  });

  assert.strictEqual(pack.exitCode, 0, pack.stderr);
  assert.lengthOf(tarballs, 1);

  return path.join(folder, ...tarballs);
});

layer(NodeServices.layer, {
  excludeTestServices: true,
})('The packed package', (it) => {
  it.effect(
    'installs into another project, whose `release.config.ts` type-checks against it, and runs its bin there',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const packFolder = yield* temporaryDirectory();
        const tarball = yield* packedTarball(packFolder);
        const typeScript = yield* installedFolder('typescript');
        const nodeTypes = yield* installedFolder('@types/node');

        const project = yield* temporaryDirectory({
          'other.yml': 'name: release-kit\n',
          'package.json': PROJECT_MANIFEST,
          'release.config.ts': CONFIG,
          'tsconfig.json': TSCONFIG,
        });

        const command = path.join(project, 'node_modules', '.bin', 'release-kit');
        const install = yield* runIn(project, 'npm', ['install', tarball, nodeTypes, '--prefix', project, '--prefer-offline', '--no-audit', '--no-fund']);

        assert.strictEqual(install.exitCode, 0, install.stderr);

        const typeCheck = yield* runIn(project, 'node', [path.join(typeScript, 'bin', 'tsc'), '-p', path.join(project, 'tsconfig.json')]);
        const help = yield* runIn(project, command, ['--help']);
        const plan = yield* runIn(project, command, ['plan', '--config', 'release.config.ts']);
        const shipped = path.join(project, 'node_modules', '@microeinhundert', 'release-kit', 'workflow', 'release-kit.yml');
        const underShipped = yield* runIn(project, 'env', [`RELEASE_KIT_WORKFLOW=${shipped}`, command, 'plan', '--config', 'release.config.ts']);
        const underOther = yield* runIn(project, 'env', [`RELEASE_KIT_WORKFLOW=${path.join(project, 'other.yml')}`, command, 'plan', '--config', 'release.config.ts']);

        const installed = yield* Effect.flatMap(fileSystem.readFileString(path.join(project, 'node_modules', '@microeinhundert', 'release-kit', 'package.json')), decodeInstalledManifest);
        const workspaces = yield* workspaceNames;

        const workspaceDependencies = Array.filter(Record.keys(installed.dependencies ?? {}), (name) => {
          return Array.contains(workspaces, name);
        });

        assert.deepStrictEqual(workspaceDependencies, [], 'the packed manifest names a workspace package, which is not published');
        assert.deepStrictEqual([typeCheck.exitCode, typeCheck.stdout], [0, '']);
        assert.strictEqual(help.exitCode, 0, help.stderr);
        assert.include(help.stdout, 'plan');
        assert.deepStrictEqual([plan.exitCode, plan.stdout], [1, ''], plan.stderr);
        assert.include(plan.stderr, '`lanes` declares no `beta` lane');
        assert.include(plan.stderr, '\nFix: Correct ');
        assert.include(underShipped.stderr, '`lanes` declares no `beta` lane', 'the bundle finds the workflow its package ships and runs under it');
        assert.strictEqual(underOther.exitCode, 1);
        assert.include(underOther.stderr, 'other.yml, differs from the workflow release-kit');
      });
    },
    CASE_TIMEOUT,
  );
});
