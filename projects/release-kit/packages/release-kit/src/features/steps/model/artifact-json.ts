import { Match, Predicate, Schema, Struct } from 'effect';

import { type BuiltArtifact, FileArtifactSchema, SiteArtifactSchema } from '#src/features/steps/model/artifact.ts';
import { TarballSchema } from '#src/shared/model/npm-records.ts';

/**
 * The content digest of an artifact's file, `sha256:<hex>`.
 */
const DIGEST = Schema.String.check(Schema.isPattern(/^sha256:[0-9a-f]{64}$/u));

/**
 * An npm artifact's `artifact.json`.
 */
const NpmArtifactFileSchema = Schema.Struct({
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
 * A release file's `artifact.json`: the file named relative to the folder, beside the name it is attached under.
 */
const ReleaseFileArtifactFileSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  digest: DIGEST,
  file: FileArtifactSchema.fields.file,
  target: Schema.Struct({
    kind: Schema.Literal('files'),
    workspace: Schema.NonEmptyString,
  }),
  version: Schema.NonEmptyString,
});

/**
 * An artifact's `artifact.json`, written beside its file by the build stage and read by every later job of the
 * reusable workflow: the target, the version, the commit it was built from and the content digest of its file
 * (`sha256:<hex>`), which the publish and release jobs check before they use it, and the tarball's record (for a site,
 * the site's tarball; for a release file, the name it is attached under), its file named relative to the folder.
 */
export const ArtifactFileSchema = Schema.Union([NpmArtifactFileSchema, SiteArtifactFileSchema, ReleaseFileArtifactFileSchema]);

/**
 * An artifact file.
 */
type ArtifactFile = typeof ArtifactFileSchema.Type;

/**
 * What every `artifact.json` records of an artifact beside its target and file.
 */
const recordedOf = ({ commit, version }: BuiltArtifact, digest: string) => {
  return {
    commit,
    digest,
    version,
  };
};

/**
 * What an artifact says of its file: where it lies, whatever else it records of it.
 */
interface BuiltFile {
  readonly file: string;
}

/**
 * What an artifact says of its file, the file named or found elsewhere.
 */
const withFile = <Built extends BuiltFile>(built: Built, file: string) => {
  return {
    ...built,
    file,
  };
};

/**
 * The `artifact.json` of an artifact whose file is the given name in its folder.
 */
export const artifactFileOf = (artifact: BuiltArtifact, name: string, digest: string) => {
  const recorded = recordedOf(artifact, digest);

  return Match.value(artifact).pipe(
    Match.withReturnType<ArtifactFile>(),
    Match.discriminatorsExhaustive('kind')({
      files: (built) => {
        return {
          ...recorded,
          file: withFile(built.file, name),
          target: Struct.pick(built, ['kind', 'workspace']),
        };
      },
      npm: (built) => {
        return {
          ...recorded,
          tarball: withFile(built.tarball, name),
          target: Struct.pick(built, ['kind', 'workspace']),
        };
      },
      pages: (built) => {
        return {
          ...recorded,
          site: withFile(built.site, name),
          target: Struct.pick(built, ['kind', 'workspace']),
        };
      },
    }),
  );
};

/**
 * What an `artifact.json` records of its artifact beside its kind and file.
 */
const builtFrom = ({ commit, target, version }: ArtifactFile) => {
  return {
    commit,
    version,
    workspace: target.workspace,
  };
};

/**
 * The artifact an `artifact.json` names, its file the given one.
 */
export const artifactOf = (read: ArtifactFile, file: string): BuiltArtifact => {
  const built = builtFrom(read);

  if (Predicate.hasProperty(read, 'tarball')) {
    return {
      ...built,
      kind: 'npm',
      tarball: withFile(read.tarball, file),
    };
  }

  if (Predicate.hasProperty(read, 'site')) {
    return {
      ...built,
      kind: 'pages',
      site: withFile(read.site, file),
    };
  }

  return {
    ...built,
    file: withFile(read.file, file),
    kind: 'files',
  };
};

/**
 * The name of the file an `artifact.json` describes.
 */
export const describedFile = (read: ArtifactFile) => {
  if (Predicate.hasProperty(read, 'tarball')) {
    return read.tarball.file;
  }

  if (Predicate.hasProperty(read, 'site')) {
    return read.site.file;
  }

  return read.file.file;
};
