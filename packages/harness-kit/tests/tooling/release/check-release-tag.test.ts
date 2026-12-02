import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, FileSystem, Path, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { decodeManifestVersion, RELEASE_TAG_PREFIX } from '#tooling/release/release-tag.ts';

/**
 * The package's folder, three folders above this file's folder.
 */
const PACKAGE_ROOT = ['..', '..', '..'];

/**
 * The version of the package, read from its manifest.
 */
const manifestVersion = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(import.meta.dirname, ...PACKAGE_ROOT, 'package.json'));
  const manifest = yield* decodeManifestVersion(text);

  return manifest.version;
});

/**
 * Runs the release workflow's check of the given tag, as the workflow runs it, and returns its exit code and output.
 */
const checkTag = Effect.fnUntraced(function* (tag: string) {
  const path = yield* Path.Path;

  return yield* runProcess(
    ChildProcess.make('node', [path.join(import.meta.dirname, ...PACKAGE_ROOT, 'tooling', 'release', 'check-release-tag.ts')], {
      env: {
        RELEASE_TAG: tag,
      },
      extendEnv: true,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );
});

layer(NodeServices.layer)('Release tag check', (it) => {
  it.effect('passes a harness-kit@ tag of the version the package manifest states', () => {
    return Effect.gen(function* () {
      const version = yield* manifestVersion;
      const run = yield* checkTag(String.concat(RELEASE_TAG_PREFIX, version));

      assert.strictEqual(run.exitCode, 0, run.stderr);
      assert.include(run.stdout, String.concat(RELEASE_TAG_PREFIX, version));
    });
  });

  it.effect('refuses a harness-kit@ tag of another version with exit 1, printing on standard error only what to do, without a stack', () => {
    return Effect.gen(function* () {
      const version = yield* manifestVersion;
      const run = yield* checkTag(String.concat(RELEASE_TAG_PREFIX, '99.0.0'));

      assert.deepStrictEqual([run.exitCode, run.stdout], [1, '']);
      assert.include(run.stderr, String.concat('does not match the version of the package manifest, ', version));
      assert.notMatch(run.stderr, /^\s+at /mu);
    });
  });

  it.effect('refuses a tag of the Site’s releases and one with nothing after harness-kit@', () => {
    return Effect.gen(function* () {
      const version = yield* manifestVersion;
      const site = yield* checkTag(String.concat('v', version));
      const bare = yield* checkTag(RELEASE_TAG_PREFIX);

      assert.deepStrictEqual([site.exitCode === 0, bare.exitCode === 0], [false, false]);
    });
  });
});
