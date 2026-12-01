import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Config, Console, Effect, FileSystem, Path } from 'effect';

import { checkReleaseTag, decodeManifestVersion } from './release-tag.ts';

/**
 * Checks the tag a release was started by, which the release workflow passes in `RELEASE_TAG`, against the version of
 * the package manifest, and fails, so the workflow stops before it builds or publishes anything, on any other tag.
 */
const checkTag = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const tag = yield* Config.String('RELEASE_TAG');
  const text = yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', 'package.json'));
  const manifest = yield* decodeManifestVersion(text);
  const released = yield* checkReleaseTag(tag, manifest.version);

  yield* Console.log(`${released} matches the version of the package manifest.`);
}).pipe(
  // A refused tag prints only what to do; a missing `RELEASE_TAG` or an unreadable manifest is reported in full.
  Effect.tapErrorTag('ReleaseTagMismatch', (mismatch) => {
    return Console.error(mismatch.message);
  }),
);

NodeRuntime.runMain(Effect.provide(checkTag, NodeServices.layer));
