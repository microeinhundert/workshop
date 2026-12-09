import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Exit, FileSystem, Function, Layer, Option, Path, Schema, Struct } from 'effect';
import { Digest } from 'effect/crypto';

import { readArtifacts, writeArtifact } from '#src/features/steps/api/artifact-files.ts';
import type { Artifact } from '#src/features/steps/model/artifact.ts';

/**
 * The commit the artifact was built from.
 */
const COMMIT = 'c0ffee0000000000000000000000000000000001';

/**
 * A build's folder with the widgets tarball `npm pack` wrote, and the artifact the build made of it.
 */
const built = Effect.fn('built')(function* () {
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory({
    'acme-widgets-1.3.0.tgz': 'widgets 1.3.0',
  });

  const artifact: Artifact = {
    commit: COMMIT,
    kind: 'npm',
    tarball: {
      file: path.join(folder, 'acme-widgets-1.3.0.tgz'),
      gitHead: COMMIT,
      integrity: 'sha512-widgets',
      name: '@acme/widgets',
      shasum: 'sha1-widgets',
      version: '1.3.0',
    },
    version: '1.3.0',
    workspace: '@acme/widgets',
  };

  return artifact;
});

/**
 * Decodes the text of an `artifact.json`, as a consumer of the artifact reads it.
 */
const decodeArtifactJson = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({
      commit: Schema.String,
      digest: Schema.String,
      target: Schema.Struct({
        kind: Schema.String,
        workspace: Schema.String,
      }),
      version: Schema.String,
    }),
  ),
);

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('Artifact files', (it) => {
  it.effect('writes each artifact beside its `artifact.json`, naming its target, version, commit and digest', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const artifact = yield* built();
      const out = yield* temporaryDirectory({});

      const folder = yield* writeArtifact(out, artifact);
      const text = yield* fileSystem.readFileString(path.join(folder, 'artifact.json'));
      const json = yield* decodeArtifactJson(text);
      const tarball = yield* fileSystem.readFileString(path.join(folder, 'acme-widgets-1.3.0.tgz'));

      assert.strictEqual(tarball, 'widgets 1.3.0');
      assert.deepInclude(json, {
        commit: COMMIT,
        target: {
          kind: 'npm',
          workspace: '@acme/widgets',
        },
        version: '1.3.0',
      });
      // The sha-256 digest of the text `widgets 1.3.0`.
      assert.strictEqual(json.digest, 'sha256:b0847512eefe7aff7fed307930bd97e9aa5672fb0e0721f8ea0c5ef5654dbcc4');
    });
  });

  it.effect('reads back what the build wrote, the tarball in the folder it was downloaded to', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const artifact = yield* built();
      const out = yield* temporaryDirectory({});
      const folder = yield* writeArtifact(out, artifact);

      const read = yield* readArtifacts(out);

      assert.deepStrictEqual(read, [
        {
          ...artifact,
          tarball: {
            ...artifact.tarball,
            file: path.join(folder, 'acme-widgets-1.3.0.tgz'),
          },
        },
      ]);
    });
  });

  it.effect('reads no artifact from a folder that is not there, as a job whose build made none', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const out = yield* temporaryDirectory({});

      const read = yield* readArtifacts(path.join(out, 'artifacts'));

      assert.deepStrictEqual(read, []);
    });
  });

  it.effect('refuses an artifact whose tarball no longer has the digest its `artifact.json` names', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const artifact = yield* built();
      const out = yield* temporaryDirectory({});
      const folder = yield* writeArtifact(out, artifact);

      yield* fileSystem.writeFileString(path.join(folder, 'acme-widgets-1.3.0.tgz'), 'widgets 1.3.0, changed');
      const exit = yield* readArtifacts(out).pipe(Effect.exit);

      const failure = Exit.findErrorOption(exit);

      assertSome(Option.map(failure, Struct.get('_tag')), 'ArtifactMismatch');
      assert.include(
        Option.match(failure, {
          onNone: Function.constant(''),
          onSome: Struct.get('message'),
        }),
        'The artifact of @acme/widgets 1.3.0 has the digest sha256:',
      );
    });
  });

  it.effect('refuses an `artifact.json` it cannot read, naming the file', () => {
    return Effect.gen(function* () {
      const out = yield* temporaryDirectory({
        'acme-widgets-1.3.0/artifact.json': '{"target": {}}',
      });

      const exit = yield* readArtifacts(out).pipe(Effect.exit);
      const failure = Exit.findErrorOption(exit);

      assertSome(Option.map(failure, Struct.get('_tag')), 'ArtifactMismatch');
      assert.include(
        Option.match(failure, {
          onNone: Function.constant(''),
          onSome: Struct.get('message'),
        }),
        'acme-widgets-1.3.0/artifact.json cannot be used',
      );
    });
  });
});
