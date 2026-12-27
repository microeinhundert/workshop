import { Match, Predicate, Struct } from 'effect';

import type { ArtifactFile, BuiltArtifact } from '#src/features/steps/model/artifact.ts';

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
