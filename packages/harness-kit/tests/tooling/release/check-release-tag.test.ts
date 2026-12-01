import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@studio/effect-kit';
import { Duration, Effect, FileSystem, Path, Schema, String } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The package's folder, three folders above this file's folder.
 */
const PACKAGE_ROOT = ['..', '..', '..'];

/**
 * The version the package manifest states.
 */
const decodeVersion = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      version: Schema.String,
    }),
  ),
);

/**
 * The version of the package, read from its manifest.
 */
const manifestVersion = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(import.meta.dirname, ...PACKAGE_ROOT, 'package.json'));
  const manifest = yield* decodeVersion(text);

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
      const run = yield* checkTag(String.concat('harness-kit@', version));

      assert.strictEqual(run.exitCode, 0, run.stderr);
      assert.include(run.stdout, String.concat('harness-kit@', version));
    });
  });

  it.effect('refuses a harness-kit@ tag of another version, naming the version the manifest states', () => {
    return Effect.gen(function* () {
      const version = yield* manifestVersion;
      const run = yield* checkTag('harness-kit@99.0.0');

      assert.notStrictEqual(run.exitCode, 0);
      assert.include(String.concat(run.stdout, run.stderr), String.concat('does not match the version of the package manifest, ', version));
    });
  });

  it.effect('refuses a tag of the Site’s releases and one with nothing after harness-kit@', () => {
    return Effect.gen(function* () {
      const version = yield* manifestVersion;
      const site = yield* checkTag(String.concat('v', version));
      const bare = yield* checkTag('harness-kit@');

      assert.deepStrictEqual([site.exitCode === 0, bare.exitCode === 0], [false, false]);
    });
  });
});
