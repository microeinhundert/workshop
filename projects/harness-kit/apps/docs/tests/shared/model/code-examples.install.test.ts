import { NodeHttpServer, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Context, Duration, Effect, FileSystem, Layer, Path, pipe, Ref, Schema, String } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { HttpRouter, HttpServer, type HttpServerRequest, HttpServerResponse } from 'effect/http';
import { ChildProcess } from 'effect/process';

import { harnessKitDist } from '#src/shared/lib/generated-pages.ts';
import { GUIDES_FOLDER } from '#tests/helpers/docs-files.ts';

/**
 * How long a case may run: installs, the file's first of which fetches Effect from npm's registry into the file's empty
 * npm cache, and four runs of the command line.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(3));

/**
 * The folder of the installation page's examples, below this package.
 */
const INSTALLATION = 'examples/getting-started/installation';

/**
 * The registry the page's `.npmrc` names, which the test points at its stand-in.
 */
const GITHUB_PACKAGES = 'npm.pkg.github.com';

/**
 * The token the test installs with, which the stand-in registry must receive.
 */
const TOKEN = 'docs-install-token';

/**
 * How long a command the case runs may take to end once it is stopped before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * The fields of the kit's manifest a registry lists for a version: what npm installs it with.
 */
const KitManifestSchema = Schema.Struct({
  bin: Schema.Record(Schema.String, Schema.String),
  dependencies: Schema.Record(Schema.String, Schema.String),
  name: Schema.String,
  version: Schema.String,
});

/**
 * The kit's manifest, read from its package.
 */
type KitManifest = typeof KitManifestSchema.Type;

/**
 * Reads the kit's manifest from its JSON text.
 */
const decodeKitManifest = Schema.decodeUnknownEffect(Schema.fromJsonString(KitManifestSchema));

/**
 * Environment variables by name.
 */
type Environment = { readonly [Name in string]: string };

/**
 * A command line: the program and its arguments.
 */
interface CommandLine {
  readonly args: readonly string[];
  readonly command: string;
}

/**
 * Runs a command in the given folder with the given environment beside the test run's, and returns its exit code and
 * what it wrote; its standard input is empty.
 */
const runIn = (folder: string, { args, command }: CommandLine, env: Environment) => {
  return runProcess(
    ChildProcess.make(command, args, {
      cwd: folder,
      env,
      extendEnv: true,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );
};

/**
 * Packs the kit's build into a tarball in a folder of the scope, as its release publishes it, and returns its bytes with
 * the kit's manifest and an empty npm cache folder of the scope for the installs.
 */
const makeInstallFixture = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const cache = yield* fileSystem.makeTempDirectoryScoped();
  const dist = yield* harnessKitDist;
  const kitFolder = path.dirname(dist);

  const pack = yield* runIn(
    kitFolder,
    {
      args: ['pack', '--ignore-scripts', '--pack-destination', folder],
      command: 'npm',
    },
    {
      // `npm pack` caches the tarball it packs too.
      npm_config_cache: cache,
    },
  );

  const files = yield* fileSystem.readDirectory(folder);
  const manifestText = yield* fileSystem.readFileString(path.join(kitFolder, 'package.json'));
  const manifest = yield* decodeKitManifest(manifestText);

  const tarballs = Array.filter(files, String.endsWith('.tgz'));

  assert.strictEqual(pack.exitCode, 0, pack.stderr);
  assert.lengthOf(tarballs, 1);

  const tarball = yield* fileSystem.readFile(path.join(folder, ...tarballs));

  return {
    cache,
    manifest,
    tarball,
  };
});

/**
 * What the file's cases share: the kit packed once, which each case serves from a stand-in registry of its own, and the
 * npm cache every install of the file uses, a folder of the file's own, so that no run reads or grows the user's
 * (`~/.npm`); the installs after the first take Effect from it. Each install's own registry URL (`registryFor`) keeps
 * the kit itself from being answered from it.
 */
class InstallFixture extends Context.Service<InstallFixture>()('@microeinhundert/harness-kit-docs/tests/shared/model/code-examples.install.test/InstallFixture', {
  make: makeInstallFixture,
}) {
  /**
   * The fixture made when the file's cases start, its folders removed when they end.
   */
  static readonly layer = Layer.effect(this, this.make);
}

/**
 * What the stand-in registry lists for the kit: its one version, whose tarball it serves below the given registry URL.
 */
const packument = (manifest: KitManifest, registry: string) => {
  return {
    'dist-tags': {
      latest: manifest.version,
    },
    name: manifest.name,
    versions: {
      [manifest.version]: {
        ...manifest,
        dist: {
          tarball: `${registry}/tarballs/harness-kit-${manifest.version}.tgz`,
        },
      },
    },
  };
};

/**
 * A stand-in for GitHub Packages that serves the kit alone and records the `Authorization` header of every request. It
 * answers below any path, the registry URL an install names (`registryFor`), and lists the tarball below the same one.
 */
const standInRegistry = (manifest: KitManifest, tarball: Uint8Array, authorizations: Ref.Ref<readonly string[]>) => {
  const routes = Layer.unwrap(
    Effect.gen(function* () {
      const origin = yield* HttpServer.addressFormattedWith(Effect.succeed);

      /**
       * Answers a request for the kit's tarball with its bytes, and any other with the kit's listing below the registry
       * URL of the request: its path up to the package's name.
       */
      const answer = Effect.fn('answer')(function* (request: HttpServerRequest.HttpServerRequest) {
        yield* Ref.update(authorizations, Array.append(request.headers.authorization ?? 'none'));

        if (pipe(request.url, String.endsWith('.tgz'))) {
          return HttpServerResponse.uint8Array(tarball, {
            contentType: 'application/octet-stream',
          });
        }

        return yield* HttpServerResponse.json(packument(manifest, String.concat(origin, pipe(request.url, String.replace(/\/[^/]*$/u, '')))));
      });

      return HttpRouter.add('GET', '/*', answer);
    }),
  );

  return HttpRouter.serve(routes, {
    disableListenLog: true,
    disableLogger: true,
  }).pipe(Layer.provideMerge(NodeHttpServer.layerTest));
};

/**
 * The page's `.npmrc` with GitHub Packages replaced by the stand-in registry at the given URL, `http://host:port/path`.
 */
const npmrcFor = (npmrc: string, registry: string) => {
  return pipe(npmrc, String.replaceAll(`https://${GITHUB_PACKAGES}`, registry), String.replaceAll(`//${GITHUB_PACKAGES}/`, `${pipe(registry, String.replace(/^http:/u, ''))}/`));
};

/**
 * A registry URL of the stand-in at the given origin that no install named before: a fresh path below it. npm keeps
 * what a registry answered in its cache, keyed by URL, and with `prefer_offline` answers from it without asking; an
 * install that named the origin alone, with a cache an earlier install on the same port had filled, would never reach
 * the stand-in.
 */
const registryFor = Effect.fn('registryFor')(function* (origin: string) {
  const secureRandom = yield* SecureRandom.SecureRandom;
  const run = yield* secureRandom.uuidV4();

  return `${origin}/${run}`;
});

/**
 * The environment the case installs and runs the kit with in the given project: the token, and the given npm cache,
 * preferred over the network.
 */
const installEnvironment = (project: string, cache: string) => {
  return {
    GITHUB_TOKEN: TOKEN,
    npm_config_audit: 'false',
    npm_config_cache: cache,
    npm_config_fund: 'false',
    npm_config_prefer_offline: 'true',
    npm_config_prefix: project,
  };
};

/**
 * Sets up the given folder as a project with the page's `.npmrc` pointed at a fresh registry URL of the stand-in at the
 * given origin, and runs the page's install script in it with the given npm cache.
 */
const installKit = Effect.fn('installKit')(function* (project: string, origin: string, cache: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const npmrc = yield* fileSystem.readFileString(path.join(INSTALLATION, '.npmrc'));
  const registry = yield* registryFor(origin);

  yield* fileSystem.writeFileString(path.join(project, '.npmrc'), npmrcFor(npmrc, registry));
  yield* fileSystem.writeFileString(path.join(project, 'package.json'), '{ "name": "fixture", "private": true, "type": "module" }\n');

  return yield* runIn(
    project,
    {
      args: [path.resolve(INSTALLATION, 'install.sh')],
      command: 'sh',
    },
    installEnvironment(project, cache),
  );
});

/**
 * The commands of a shell script, without its shebang, comments, `set` lines and blank lines.
 */
const scriptCommands = (script: string) => {
  return Array.filter(String.split(script, '\n'), (line) => {
    return String.isNonEmpty(line) && !/^(?:#|set )/u.test(line);
  });
};

/**
 * The lines of the page's install tabs: its `npm` code block that installs the kit.
 */
const INSTALL_TABS = /^```npm\n(?<commands>npm install[\s\S]*?)\n```$/mu;

// The fixture packs the kit once for the block, so its build gets the block's timeout: Vitest's 10 s hook default is
// too short for `npm pack` on a loaded machine.
layer(InstallFixture.layer.pipe(Layer.provideMerge(Layer.merge(NodeServices.layer, SecureRandom.layerWebCrypto))), {
  excludeTestServices: true,
  timeout: Duration.minutes(1),
})('The installation page', (it) => {
  it.effect('shows in its install tabs the commands of the script the test installs with', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const page = yield* fileSystem.readFileString(`${GUIDES_FOLDER}/getting-started/installation.mdx`);
      const script = yield* fileSystem.readFileString('examples/getting-started/installation/install.sh');

      assert.deepStrictEqual(String.split(INSTALL_TABS.exec(page)?.groups?.commands ?? '', '\n'), scriptCommands(script));
    });
  });

  it.effect(
    "installs the kit as it says, with its .npmrc and a token, and the quick start's settings sync turns the hooks on",
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const project = yield* fileSystem.makeTempDirectoryScoped();
        const { cache, manifest, tarball } = yield* InstallFixture;
        const authorizations = yield* Ref.make<readonly string[]>([]);
        const registry = yield* Layer.build(standInRegistry(manifest, tarball, authorizations));
        const origin = yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(registry));
        const config = yield* fileSystem.readFileString('examples/getting-started/quick-start.config.ts');

        yield* fileSystem.writeFileString(path.join(project, 'harness.config.ts'), config);

        const install = yield* installKit(project, origin, cache);
        const environment = installEnvironment(project, cache);

        const sync = yield* runIn(
          project,
          {
            args: ['harness-kit', 'settings', 'sync'],
            command: 'npx',
          },
          environment,
        );

        const check = yield* runIn(
          project,
          {
            args: ['harness-kit', 'config', 'check'],
            command: 'npx',
          },
          environment,
        );

        const settings = yield* fileSystem.readFileString(path.join(project, '.claude', 'settings.json'));
        const sent = yield* Ref.get(authorizations);

        assert.strictEqual(install.exitCode, 0, install.stderr);
        assert.include(install.stdout, manifest.version);
        assert.deepStrictEqual([sync.exitCode, check.exitCode], [0, 0], String.concat(sync.stderr, check.stderr));
        assert.include(check.stdout, 'holds the hook entries the configuration needs');
        assert.include(settings, 'node_modules/@microeinhundert/harness-kit/dist/cli.mjs');
        assert.isNotEmpty(sent);
        assert.deepStrictEqual(Array.dedupe(sent), [`Bearer ${TOKEN}`]);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'sends every install to the stand-in registry, even one on the port of an install before it',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        // Both installs share the file's npm cache, so that the second could be answered from what the first cached.
        const { cache, manifest, tarball } = yield* InstallFixture;
        const authorizations = yield* Ref.make<readonly string[]>([]);
        const registry = yield* Layer.build(standInRegistry(manifest, tarball, authorizations));
        const origin = yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(registry));

        const sentByInstall = yield* Effect.forEach(
          [1, 2],
          () => {
            return Effect.gen(function* () {
              const project = yield* fileSystem.makeTempDirectoryScoped();
              const install = yield* installKit(project, origin, cache);

              assert.strictEqual(install.exitCode, 0, install.stderr);

              return yield* Ref.getAndSet(authorizations, []);
            });
          },
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(sentByInstall, [
          [`Bearer ${TOKEN}`, `Bearer ${TOKEN}`],
          [`Bearer ${TOKEN}`, `Bearer ${TOKEN}`],
        ]);
      });
    },
    CASE_TIMEOUT,
  );
});
