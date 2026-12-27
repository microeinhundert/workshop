import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, Random } from 'effect';
import { ChildProcess } from 'effect/process';

import { THIS_PLATFORM } from '#src/features/install/api/this-platform.ts';
import { type StagePlatform, StageRelease, StageVersion } from '#src/features/install/model/stage-release.ts';

/**
 * The program of the stand-in for the packaged Stage, inside its archive.
 */
export const STAGE_EXECUTABLE = StageRelease.fields.executable.make('Stage.app/Contents/MacOS/Stage');

/**
 * How many random numbers the stand-in holds: they do not compress, so its archive arrives in several pieces.
 */
const FILLER_NUMBERS = 40_000;

/**
 * What a packaged Stage in a test says of itself.
 */
interface StageAnswers {
  readonly apiVersion: number;
  readonly files: FileTree;
  readonly platform: StagePlatform;
  /**
   * The text of its program, where the test names no files.
   */
  readonly program: string;
  readonly version: string;
}

/**
 * A packaged Stage of a test: its archive, and what a person tells `sign-release` of it.
 */
export interface PackagedStage extends Pick<StageRelease, 'apiVersion' | 'executable' | 'platform' | 'version'> {
  readonly file: string;
}

/**
 * Makes the program of a stand-in executable, with a link to it beside it, where the stand-in has one.
 */
const completeProgram = Effect.fnUntraced(function* (content: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const program = path.join(content, STAGE_EXECUTABLE);
  const hasProgram = yield* fileSystem.exists(program);

  if (hasProgram) {
    yield* fileSystem.chmod(program, 0o755);
    yield* fileSystem.symlink('MacOS/Stage', path.join(content, 'Stage.app', 'Contents', 'Current'));
  }
});

/**
 * A `.tar.gz` of the given name, in a folder of its own, that holds the given files.
 */
const packedArchive = Effect.fnUntraced(function* (name: string, files: FileTree) {
  const path = yield* Path.Path;
  const content = yield* temporaryDirectory(files);
  const folder = yield* temporaryDirectory();
  const file = path.join(folder, name);

  yield* completeProgram(content);
  yield* runProcess(
    ChildProcess.make('/usr/bin/tar', ['-czf', file, '-C', content, '.'], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  return file;
});

/**
 * The files of a stand-in for the packaged Stage: its program, and filler.
 */
const stageFiles = Effect.fnUntraced(function* (program: string) {
  const filler = yield* Effect.replicateEffect(Random.nextInt, FILLER_NUMBERS, {
    concurrency: 1,
  });

  const files: FileTree = {
    'Stage.app/Contents/Resources/filler.txt': Array.join(Array.map(filler, String), ' '),
    [STAGE_EXECUTABLE]: program,
  };

  return files;
});

/**
 * A packaged Stage for this machine that speaks the client's version of the API and whose program prints its own, but
 * for what a test says otherwise.
 */
export const packagedStage = Effect.fnUntraced(function* (answers: Partial<StageAnswers> = {}) {
  const version = answers.version ?? '1.0.0';
  const files = answers.files ?? (yield* stageFiles(answers.program ?? `#!/bin/sh\necho ${version}\n`));
  const file = yield* packedArchive(`stage-${version}.tar.gz`, files);

  const stage: PackagedStage = {
    apiVersion: answers.apiVersion ?? STAGE_API_VERSION,
    executable: STAGE_EXECUTABLE,
    file,
    platform: answers.platform ?? THIS_PLATFORM,
    version: StageVersion.make(version),
  };

  return stage;
});
