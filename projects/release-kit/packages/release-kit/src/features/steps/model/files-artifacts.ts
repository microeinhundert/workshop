import { Array, Option, pipe, Result } from 'effect';

import type { FileRelease } from '#src/features/plan/model/files-plan.ts';
import type { BuiltArtifact, FileArtifact } from '#src/features/steps/model/artifact.ts';
import { ArtifactMismatch, ArtifactMissing } from '#src/features/steps/model/step-failures.ts';

/**
 * A release of files with what the run's jobs made of each file its draft lacks.
 */
export interface BuiltFiles {
  readonly files: readonly FileArtifact[];
  readonly release: FileRelease;
}

/**
 * The files the run's jobs made of a release's workspace and version, whatever commit it built them from.
 */
const filesOf = (artifacts: readonly BuiltArtifact[], release: FileRelease) => {
  return Array.filterMap(artifacts, (artifact) => {
    if (artifact.kind !== 'files' || artifact.workspace !== release.workspace) {
      return Result.failVoid;
    }

    if (artifact.version !== release.version) {
      return Result.failVoid;
    }

    return Result.succeed<FileArtifact>(artifact);
  });
};

/**
 * The artifact of one release file among those the run's jobs made of its version: it is refused where it is missing,
 * or was built from another commit than the one the run releases, since a wrong file must never ship.
 */
const requireFile = (artifacts: readonly FileArtifact[], release: FileRelease) => {
  return (name: string): Result.Result<FileArtifact, ArtifactMismatch | ArtifactMissing> => {
    const found = Array.findFirst(artifacts, ({ file }) => {
      return file.name === name;
    });

    const label = `${name} of ${release.workspace} ${release.version}`;

    if (Option.isNone(found)) {
      return Result.fail(
        ArtifactMissing.make({
          fix: "Where one of this job's download steps failed, or a job that builds files was cancelled, rerun the failed jobs; otherwise rerun the whole workflow, so that the files this job attaches are built.",
          message: `No job of the run made ${label} from commit ${release.commit}, or this job could not download it.`,
        }),
      );
    }

    if (found.value.commit !== release.commit) {
      return Result.fail(
        ArtifactMismatch.make({
          fix: 'Rerun the whole workflow, so that the files are built from the commit the run releases.',
          message: `${label} was built from commit ${found.value.commit}, but the run releases commit ${release.commit}.`,
        }),
      );
    }

    return Result.succeed(found.value);
  };
};

/**
 * What the run's jobs made of each file a release lacks ({@link requireFile}), or the first one's failure.
 */
export const requireBuiltFiles = (artifacts: readonly BuiltArtifact[], release: FileRelease): Result.Result<BuiltFiles, ArtifactMismatch | ArtifactMissing> => {
  return pipe(
    release.files,
    Array.map(requireFile(filesOf(artifacts, release), release)),
    Result.all,
    Result.map((files) => {
      return {
        files,
        release,
      };
    }),
  );
};
