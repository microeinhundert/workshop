import { Array, Option, Result, Schema } from 'effect';

import { ArtifactMismatch, ArtifactMissing } from '#src/features/steps/model/step-failures.ts';
import { TarballSchema } from '#src/shared/model/npm-records.ts';

/**
 * What the `Build` step made for one release: the target (its kind and workspace), the version and commit it was built
 * from, and the npm tarball. Every later step uses this artifact, never a rebuild.
 */
const ArtifactSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  kind: Schema.Literal('npm'),
  tarball: TarballSchema,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * An artifact.
 */
export type Artifact = typeof ArtifactSchema.Type;

/**
 * What the `Build` step made for one release of a Pages target: the target (its kind and workspace), the version and
 * commit it was built from, and the site's gzipped tarball, which the release attaches to its GitHub Release and every
 * deployment unpacks.
 */
const SiteArtifactSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  kind: Schema.Literal('pages'),
  site: Schema.Struct({
    file: Schema.NonEmptyString,
  }),
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A site artifact.
 */
export type SiteArtifact = typeof SiteArtifactSchema.Type;

/**
 * What a build made, of any kind: an npm tarball ({@link Artifact}) or a site ({@link SiteArtifact}).
 */
export type BuiltArtifact = Artifact | SiteArtifact;

/**
 * Whether an artifact was built of a workspace's version.
 */
const builtOf = (artifact: BuiltArtifact, version: { readonly version: string; readonly workspace: string }) => {
  return artifact.workspace === version.workspace && artifact.version === version.version;
};

/**
 * How a failure names what a build makes of a kind, and what a job plans of it.
 */
const builtNouns = (kind: BuiltArtifact['kind']) => {
  if (kind !== 'npm') {
    return {
      made: 'site',
      planned: 'site',
    };
  }

  return {
    made: 'artifact',
    planned: 'release',
  };
};

/**
 * What a job asks the build's artifact of: a workspace's version and the commit the run releases it from.
 */
interface ReleasedBuild {
  readonly commit: string;
  readonly version: string;
  readonly workspace: string;
}

/**
 * The artifacts of one kind.
 */
type BuiltOfKind<Kind extends BuiltArtifact['kind']> = Extract<
  BuiltArtifact,
  {
    readonly kind: Kind;
  }
>;

/**
 * The failure of a job that finds no artifact of a kind for a release.
 */
const artifactMissing = (kind: BuiltArtifact['kind'], release: ReleasedBuild) => {
  const { made, planned } = builtNouns(kind);

  return ArtifactMissing.make({
    fix: `Where this job's 'Download the artifacts' step failed, rerun the failed jobs; otherwise rerun the whole workflow, so that its build job builds the ${planned} this job plans.`,
    message: `The build job made no ${made} of ${release.workspace} ${release.version} from commit ${release.commit}, or this job could not download it.`,
  });
};

/**
 * The failure of a job that finds a release's artifact built from another commit than the one the run releases.
 */
const artifactMismatch = (found: BuiltArtifact, release: ReleasedBuild) => {
  const { made, planned } = builtNouns(found.kind);

  return ArtifactMismatch.make({
    fix: `Rerun the whole workflow, so that its build job builds the ${planned} from the commit the run releases.`,
    message: `The ${made} of ${release.workspace} ${release.version} was built from commit ${found.commit}, but the run releases commit ${release.commit}.`,
  });
};

/**
 * The artifact of a kind the build job made for a release. One that is missing, or was built from another commit than
 * the one the run releases, is refused, since a wrong artifact must never ship.
 */
export const requireBuiltArtifact = <Kind extends BuiltArtifact['kind']>(artifacts: readonly BuiltArtifact[], kind: Kind, release: ReleasedBuild): Result.Result<BuiltOfKind<Kind>, ArtifactMismatch | ArtifactMissing> => {
  const found = Array.findFirst(artifacts, (artifact): artifact is BuiltOfKind<Kind> => {
    return artifact.kind === kind && builtOf(artifact, release);
  });

  if (Option.isNone(found)) {
    return Result.fail(artifactMissing(kind, release));
  }

  if (found.value.commit !== release.commit) {
    return Result.fail(artifactMismatch(found.value, release));
  }

  return Result.succeed(found.value);
};

/**
 * The content digest of an artifact's file, `sha256:<hex>`.
 */
const DIGEST = Schema.String.check(Schema.isPattern(/^sha256:[0-9a-f]{64}$/u));

/**
 * An npm artifact's `artifact.json`.
 */
export const NpmArtifactFileSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  digest: DIGEST,
  tarball: TarballSchema,
  target: Schema.Struct({
    kind: Schema.Literal('npm'),
    workspace: Schema.NonEmptyString,
  }),
  version: Schema.NonEmptyString,
});

/**
 * A site artifact's `artifact.json`: the site's tarball named relative to the folder.
 */
const SiteArtifactFileSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  digest: DIGEST,
  site: SiteArtifactSchema.fields.site,
  target: Schema.Struct({
    kind: Schema.Literal('pages'),
    workspace: Schema.NonEmptyString,
  }),
  version: Schema.NonEmptyString,
});

/**
 * An artifact's `artifact.json`, written beside its file by the build stage and read by every later job of the
 * reusable workflow: the target, the version, the commit it was built from and the content digest of its file
 * (`sha256:<hex>`), which the publish and release jobs check before they use it, and the tarball's record (for a site,
 * the site's tarball), its file named relative to the folder.
 */
export const ArtifactFileSchema = Schema.Union([NpmArtifactFileSchema, SiteArtifactFileSchema]);

/**
 * An artifact file.
 */
export type ArtifactFile = typeof ArtifactFileSchema.Type;
