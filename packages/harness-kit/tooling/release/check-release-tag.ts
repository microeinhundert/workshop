import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Config, Console, Effect, FileSystem, Path, Schema } from 'effect';

import { checkReleaseTag } from './release-tag.ts';

/**
 * The version the package manifest states, the one source of the version (ADR 0013).
 */
const decodeVersion = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      version: Schema.String,
    }),
  ),
);

/**
 * Checks the tag a release was started by, which the release workflow passes in `RELEASE_TAG`, against the version of
 * the package manifest, and fails, so the workflow stops before it builds or publishes anything, on any other tag.
 */
const checkTag = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const tag = yield* Config.String('RELEASE_TAG');
  const text = yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', 'package.json'));
  const manifest = yield* decodeVersion(text);
  const released = yield* checkReleaseTag(tag, manifest.version);

  yield* Console.log(`${released} matches the version of the package manifest.`);
});

NodeRuntime.runMain(Effect.provide(checkTag, NodeServices.layer));
