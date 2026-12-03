import { Effect, Schema, String } from 'effect';

import { ReleaseTagMismatch } from './release-failures.ts';

/**
 * What every release tag of the kit starts with, apart from the Site's `v*` tags (ADR 0013).
 */
export const RELEASE_TAG_PREFIX = 'harness-kit@';

/**
 * Reads the version a package manifest states, the one source of the version (ADR 0013).
 */
export const decodeManifestVersion = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      version: Schema.String,
    }),
  ),
);

/**
 * The release tag pushed for a version: `harness-kit@1.0.0` for `1.0.0`.
 */
const releaseTagOf = (version: string): string => {
  return String.concat(RELEASE_TAG_PREFIX, version);
};

/**
 * Passes a tag that is the release tag of the given version, and fails with what to do for any other tag.
 */
export const checkReleaseTag = (tag: string, version: string): Effect.Effect<string, ReleaseTagMismatch> => {
  const expected = releaseTagOf(version);

  if (tag === expected) {
    return Effect.succeed(expected);
  }

  return Effect.fail(
    ReleaseTagMismatch.make({
      message: `The tag ${tag} does not match the version of the package manifest, ${version}: release it with the tag ${expected}, or set the version first (npm version <x.y.z> --no-git-tag-version in projects/harness-kit/packages/harness-kit) in a pull request and tag its merge.`,
    }),
  );
};
