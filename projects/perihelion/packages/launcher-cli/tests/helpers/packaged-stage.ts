import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import type { FileTree } from '@microeinhundert/test-kit';
import { InnerPath, type NamedVersion, Platform, VersionNumber } from '@microeinhundert/updates';
import { bundleFiles, packedArchive } from '@microeinhundert/updates/testing';
import { Effect } from 'effect';

import type { StageVersion } from '#src/shared/model/stage-version.ts';

/**
 * The program of the stand-in for the packaged Stage, inside its archive.
 */
export const STAGE_EXECUTABLE = InnerPath.make('Stage.app/Contents/MacOS/Stage');

/**
 * The machine the tests run on.
 */
const THIS_PLATFORM = Platform.make(`${globalThis.process.platform}-${globalThis.process.arch}`);

/**
 * What a packaged Stage in a test says of itself.
 */
interface StageAnswers {
  readonly apiVersion: number;
  readonly files: FileTree;
  readonly platform: Platform;
  /**
   * The text of its program, where the test names no files.
   */
  readonly program: string;
  readonly version: string;
}

/**
 * A packaged Stage of a test: its archive, and what a person tells `sign-stage-version` of it.
 */
export interface PackagedStage extends NamedVersion<StageVersion> {
  readonly file: string;
}

/**
 * A packaged Stage for this machine that speaks the client's version of the
 * API and whose program prints its own, but for what a test says otherwise.
 */
export const packagedStage = Effect.fnUntraced(function* (answers: Partial<StageAnswers> = {}) {
  const version = answers.version ?? '1.0.0';
  const files = answers.files ?? (yield* bundleFiles(STAGE_EXECUTABLE, answers.program ?? `#!/bin/sh\necho ${version}\n`));

  const file = yield* packedArchive({
    files,
    name: `stage-${version}.tar.gz`,
    program: STAGE_EXECUTABLE,
  });

  const stage: PackagedStage = {
    apiVersion: answers.apiVersion ?? STAGE_API_VERSION,
    executable: STAGE_EXECUTABLE,
    file,
    platform: answers.platform ?? THIS_PLATFORM,
    version: VersionNumber.make(version),
  };

  return stage;
});
