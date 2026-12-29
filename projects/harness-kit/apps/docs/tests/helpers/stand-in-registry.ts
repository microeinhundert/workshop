import { NodeHttpServer } from '@effect/platform-node';
import { assert } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Array, Context, Effect, FileSystem, Layer, Path, pipe, Ref, Schema, String } from 'effect';
import { HttpRouter, HttpServer, type HttpServerRequest, HttpServerResponse } from 'effect/http';
import { ChildProcess } from 'effect/process';

import { harnessKitDist } from '#src/shared/lib/harness-kit-sources.ts';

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
const decodeKitManifest = Schema.decodeEffect(Schema.fromJsonString(KitManifestSchema));

/**
 * Packs the kit in the given folder into a tarball, as its release publishes it, and returns the tarball's bytes.
 */
const packKit = Effect.fn('packKit')(function* (kitFolder: string, cache: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  const pack = yield* runProcess(
    ChildProcess.make('npm', ['pack', '--ignore-scripts', '--pack-destination', folder], {
      cwd: kitFolder,
      env: {
        // `npm pack` caches the tarball it packs too.
        npm_config_cache: cache,
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  assert.strictEqual(pack.exitCode, 0, pack.stderr);

  const files = yield* fileSystem.readDirectory(folder);
  const tarballs = Array.filter(files, String.endsWith('.tgz'));

  assert.lengthOf(tarballs, 1);

  return yield* fileSystem.readFile(path.join(folder, ...tarballs));
});

/**
 * The kit's tarball and manifest, and an empty npm cache folder of the scope for the installs.
 */
const makePackedKit = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const cache = yield* fileSystem.makeTempDirectoryScoped();
  const dist = yield* harnessKitDist;
  const kitFolder = path.dirname(dist);
  const manifestText = yield* fileSystem.readFileString(path.join(kitFolder, 'package.json'));
  const manifest = yield* decodeKitManifest(manifestText);
  const tarball = yield* packKit(kitFolder, cache);

  return {
    cache,
    manifest,
    tarball,
  };
});

/**
 * What the installs of a test file share: the kit packed once, which each case serves from a stand-in
 * registry of its own, and the npm cache every install of the file uses, a folder of the file's own,
 * so that no run reads or grows the user's (`~/.npm`); the installs after the first take Effect from
 * it. Each install names a registry URL of its own, so that the kit itself is never answered from it.
 */
export class PackedKit extends Context.Service<PackedKit>()('@microeinhundert/harness-kit-docs/tests/helpers/stand-in-registry/PackedKit', {
  make: makePackedKit,
}) {
  /**
   * The kit packed when the file's cases start, its folders removed when they end.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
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
 * The route of the stand-in registry: it answers a request for the kit's tarball with its bytes, and any other with the
 * kit's listing below the registry URL of the request (its path up to the package's name), and records its URL.
 */
const registryRoute = (requests: Ref.Ref<readonly string[]>) => {
  return Layer.unwrap(
    Effect.gen(function* () {
      const { manifest, tarball } = yield* PackedKit;
      const origin = yield* HttpServer.addressFormattedWith(Effect.succeed);

      /**
       * Answers one request.
       */
      const answer = Effect.fn('answer')(function* (request: HttpServerRequest.HttpServerRequest) {
        yield* Ref.update(requests, Array.append(request.url));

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
};

/**
 * Starts a stand-in for the npm registry on the loopback address, which serves the kit alone below
 * any path until the scope ends, and returns its origin and the URL of every request it got.
 */
export const startRegistry = Effect.gen(function* () {
  const requests = yield* Ref.make<readonly string[]>([]);

  const server = HttpRouter.serve(registryRoute(requests), {
    disableListenLog: true,
    disableLogger: true,
  }).pipe(Layer.provideMerge(NodeHttpServer.layerTest));

  const services = yield* Layer.build(server);
  const origin = yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(services));

  return {
    origin,
    requests,
  };
});
