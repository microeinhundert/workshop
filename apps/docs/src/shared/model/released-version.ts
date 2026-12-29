import { Option, Schema } from 'effect';

/**
 * A version that is a release and nothing else: three numbers, no prerelease part and no build metadata.
 */
const StableVersion = Schema.String.check(Schema.isPattern(/^\d+\.\d+\.\d+$/u));

/**
 * Whether a version is a release and nothing else.
 */
const isStableVersion = Schema.is(StableVersion);

/**
 * A commit as git names it in full: forty hexadecimal digits. What the registry records is untrusted and goes to git,
 * so anything else (a branch, which would build a moving target, or a text git would read as an option) is no commit.
 */
const Commit = Schema.String.check(Schema.isPattern(/^[0-9a-f]{40}$/u));

/**
 * Whether a commit npm records is a full commit id.
 */
const isCommit = Schema.is(Commit);

/**
 * What the registry says a package's released version is, which is what an install of the package gets:
 * the version npm's `latest` dist-tag names (`Released`), with the commit npm records it was published
 * from where it records one; none where the registry holds no such package, no `latest` or a `latest`
 * that is a prerelease (`Unreleased`); or the registry could not be asked (`RegistryUnreachable`), with
 * why, so that nothing shows a version it could not check. A version staged and not yet approved, one
 * under another dist-tag and a higher one the registry also serves are never the released one.
 */
export const ReleasedVersion = Schema.TaggedUnion({
  RegistryUnreachable: {
    reason: Schema.String,
  },
  Released: {
    commit: Schema.Option(Schema.NonEmptyString),
    version: Schema.NonEmptyString,
  },
  Unreleased: {},
});

/**
 * What the registry says a package's released version is.
 */
export type ReleasedVersion = typeof ReleasedVersion.Type;

/**
 * What the registry records of the version a dist-tag names: the version, and the commit it was published from
 * (`gitHead`), which npm writes where the package was published from a git checkout.
 */
export const TaggedManifest = Schema.Struct({
  gitHead: Schema.String.pipe(Schema.optionalKey),
  version: Schema.String,
});

/**
 * What the registry records of the version a dist-tag names.
 */
export type TaggedManifest = typeof TaggedManifest.Type;

/**
 * The released version that the manifest of `latest` names: its version and
 * commit where the version is a release, none where it is a prerelease.
 */
export const releasedVersionOf = (manifest: TaggedManifest): ReleasedVersion => {
  if (!isStableVersion(manifest.version)) {
    return ReleasedVersion.cases.Unreleased.make({});
  }

  return ReleasedVersion.cases.Released.make({
    commit: Option.filter(Option.fromUndefinedOr(manifest.gitHead), isCommit),
    version: manifest.version,
  });
};
