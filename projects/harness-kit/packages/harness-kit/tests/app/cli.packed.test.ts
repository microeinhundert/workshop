import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess, unindent } from '@microeinhundert/effect-kit';
import { workspaceFolderList } from '@microeinhundert/oxlint-config/workspace-folders';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, FileSystem, Path, pipe, Record, Schema, String } from 'effect';
import { Url } from 'effect/http';
import { ChildProcess } from 'effect/process';

import { hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { binEnvironment, freshBundledBin, runBundleCopyIn } from '#tests/helpers/bundled-bin.ts';
import { repositoryPath } from '#tests/helpers/repository-files.ts';
import { PACKAGE_ENTRIES } from '#tooling/pack/package-entries.ts';

/**
 * How long the case may run: packing, an install that may fetch Effect into a cold npm cache, a type check and four
 * runs of the bin.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(3));

/**
 * The package's folder, two folders above this file's folder.
 */
const PACKAGE_ROOT = ['..', '..'];

/**
 * The tarball `npm pack` writes for the package.
 */
const TARBALL = /^microeinhundert-harness-kit-\d+\.\d+\.\d+\.tgz$/u;

/**
 * A configuration as another project writes it against the installed package: a Policy in code that imports Effect from
 * the package's `/effect` entry and refuses `rm -rf`, and three lines the type check must refuse (an entry's options
 * among them), which fail the check when the declarations type nothing.
 */
const CONFIG = unindent`
  import { DecisionSchema, defineConfig, type HookInput } from '@microeinhundert/harness-kit';
  import { Duration, Effect, Option, Predicate, String } from '@microeinhundert/harness-kit/effect';

  const removesRecursively = (input: HookInput): boolean => {
    return Predicate.isTagged(input, 'PreToolUse') && Option.exists(input.toolInput.command, String.includes('rm -rf'));
  };

  // Never called: the type check alone reads these.
  export const mistakes = () => {
    // @ts-expect-error A Deny names its reason and its fix.
    DecisionSchema.cases.Deny.make({});

    // @ts-expect-error A number is no Duration.
    const notADuration: Duration.Duration = 1;

    // @ts-expect-error An entry's options are typed by its use: disableEnvs holds { name, value } objects.
    defineConfig({ policies: [{ id: 'hook-bypass', options: { disableEnvs: ['HUSKY=0'] }, use: 'hook-bypass' }] });

    return notADuration;
  };

  export default defineConfig({
    policies: [
      {
        events: ['PreToolUse'],
        failMode: 'closed',
        id: 'no-recursive-removal',
        run: (input) => {
          if (removesRecursively(input)) {
            return Effect.succeed(DecisionSchema.cases.Deny.make({ fix: 'Remove the files one by one.', reason: 'An agent does not remove folders recursively.' }));
          }

          return Effect.succeed(DecisionSchema.cases.Allow.make({}));
        },
        timeout: Duration.seconds(1),
        tools: ['Bash'],
      },
    ],
  });
`;

/**
 * The project's TypeScript settings: Node's own module resolution, which reads the package's `exports`, with every
 * declaration checked, the package's own included. Node's typings are the project's own, installed beside the package,
 * as in any project on Node: the declarations of `/effect/platform-node` name Node's types.
 */
const TSCONFIG = unindent`
  {
    "compilerOptions": {
      "exactOptionalPropertyTypes": true,
      "lib": ["es2025", "dom"],
      "module": "nodenext",
      "noEmit": true,
      "skipLibCheck": false,
      "strict": true,
      "target": "es2025",
      "types": ["node"]
    },
    "include": ["harness.config.ts", "subpaths.ts"]
  }
`;

/**
 * The specifier another project imports a published entry by: the core library as the package itself, every other
 * entry as a subpath under its name.
 */
const specifierOf = (name: string) => {
  if (name !== 'harness-kit') {
    return `@microeinhundert/harness-kit/${name}`;
  }

  return '@microeinhundert/harness-kit';
};

/**
 * The specifier of every entry the build writes (`PACKAGE_ENTRIES`) but the bin.
 */
const SUBPATH_SPECIFIERS = pipe(PACKAGE_ENTRIES, Record.remove('cli'), Record.keys, Array.map(specifierOf));

/**
 * A module of the other project that imports every published entry: run, it prints how many exports each specifier
 * loads; type-checked, each entry must refuse an export it does not have, which fails when the entry's declarations are
 * missing or type it as `any`.
 */
const subpathsModule = (specifiers: readonly string[]) => {
  const imports = Array.map(specifiers, (specifier, index) => {
    return `import * as entry${index} from '${specifier}';`;
  });

  const missing = Array.map(specifiers, (_, index) => {
    return `    // @ts-expect-error An entry typed by its declarations has no such export.\n    entry${index}.notAnExport,`;
  });

  const counts = Array.map(specifiers, (specifier, index) => {
    return `  '${specifier}': Object.keys(entry${index}).length,`;
  });

  return Array.join([...imports, '', '// Never called: the type check alone reads these.', 'export const untyped = () => {', '  return [', ...missing, '  ];', '};', '', 'console.log(JSON.stringify({', ...counts, '}));', ''], '\n');
};

/**
 * What the subpaths module prints: the number of exports each specifier loads.
 */
const decodeExportCounts = Schema.decodeEffect(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Finite)));

/**
 * The manifest of the project the package is installed into.
 */
const PROJECT_MANIFEST = '{ "name": "fixture", "private": true, "type": "module" }';

/**
 * How long a command the case runs may take to end once it is stopped before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * Runs a command in the given folder and returns its exit code and what it wrote; its standard input is empty.
 */
const runIn = (folder: string, command: string, args: readonly string[]) => {
  return runProcess(
    ChildProcess.make(command, args, {
      cwd: folder,
      env: binEnvironment(),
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
 * The path of the TypeScript compiler's command line the package is type-checked with.
 */
const typeScriptCompiler = Effect.gen(function* () {
  const path = yield* Path.Path;
  const folder = yield* installedFolder('typescript');

  return path.join(folder, 'bin', 'tsc');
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
 * The names of the repository's workspace packages, none of which is published but the kit itself.
 */
const workspaceNames = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* repositoryPath('.');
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
 * Packs the package's build into a tarball in the given folder and returns the tarball's path. Every path is given to
 * npm explicitly, since `npm run` hands the tests a `npm_config_prefix` that would otherwise point npm at the package.
 */
const packedTarball = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, ...PACKAGE_ROOT);

  yield* freshBundledBin;

  const pack = yield* runIn(packageRoot, 'npm', ['pack', '--ignore-scripts', '--pack-destination', folder]);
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
    'installs into another project, which imports and type-checks every published entry, whose configuration type-checks against it and whose hooks it answers',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const packFolder = yield* temporaryDirectory();
        const tarball = yield* packedTarball(packFolder);
        const compiler = yield* typeScriptCompiler;

        const project = yield* temporaryDirectory({
          'harness.config.ts': CONFIG,
          'package.json': PROJECT_MANIFEST,
          'subpaths.ts': subpathsModule(SUBPATH_SPECIFIERS),
          'tsconfig.json': TSCONFIG,
        });

        const command = path.join(project, 'node_modules', '.bin', 'harness-kit');
        const nodeTypes = yield* installedFolder('@types/node');
        const install = yield* runIn(project, 'npm', ['install', tarball, nodeTypes, '--prefix', project, '--prefer-offline', '--no-audit', '--no-fund']);

        assert.strictEqual(install.exitCode, 0, install.stderr);

        const typeCheck = yield* runIn(project, 'node', [compiler, '-p', path.join(project, 'tsconfig.json')]);
        const sync = yield* runIn(project, command, ['settings', 'sync']);
        const check = yield* runIn(project, command, ['config', 'check']);
        const subpaths = yield* runIn(project, 'node', [path.join(project, 'subpaths.ts')]);

        assert.strictEqual(subpaths.exitCode, 0, subpaths.stderr);

        const exportCounts = yield* decodeExportCounts(subpaths.stdout);

        const emptyEntries = Record.keys(
          Record.filter(exportCounts, (count) => {
            return count === 0;
          }),
        );

        const installed = yield* Effect.flatMap(fileSystem.readFileString(path.join(project, 'node_modules', '@microeinhundert', 'harness-kit', 'package.json')), decodeInstalledManifest);
        const workspaces = yield* workspaceNames;

        const workspaceDependencies = Array.filter(Record.keys(installed.dependencies ?? {}), (name) => {
          return Array.contains(workspaces, name);
        });

        const bin = {
          bin: path.join(project, 'node_modules', '@microeinhundert', 'harness-kit', 'dist', 'cli.mjs'),
          env: {},
          project,
        };

        const refused = yield* runBundleCopyIn(bin, ['hook', 'PreToolUse'], hookPayloadOf(preToolUse('rm -rf build')));
        const allowed = yield* runBundleCopyIn(bin, ['hook', 'PreToolUse'], hookPayloadOf(preToolUse('ls build')));

        assert.deepStrictEqual(workspaceDependencies, [], 'the packed manifest names a workspace package, which is not published');
        assert.deepStrictEqual([typeCheck.exitCode, typeCheck.stdout], [0, '']);
        assert.deepStrictEqual(Record.keys(exportCounts), SUBPATH_SPECIFIERS);
        assert.deepStrictEqual(emptyEntries, [], 'a published entry loads no export');
        assert.deepStrictEqual([sync.exitCode, check.exitCode], [0, 0], String.concat(sync.stderr, check.stderr));
        assert.include(check.stdout, 'holds the hook entries the configuration needs');
        assert.deepStrictEqual([refused.exitCode, allowed.exitCode], [2, 0]);
        assert.include(refused.stderr, 'An agent does not remove folders recursively.');
      });
    },
    CASE_TIMEOUT,
  );
});
