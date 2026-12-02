import { Effect, FileSystem, Option, Path } from 'effect';

import type { SpecOutcome } from '#src/features/browser/model/spec-outcome.ts';
import type { CaseId } from '#src/features/plan/model/case-id.ts';
import { encodeMp4 } from '#src/features/report/api/mp4-encoding.ts';

/**
 * Where the files of one case go: the results folder and the case whose name they carry.
 */
interface CaseFolder {
  readonly caseId: CaseId;
  readonly folder: string;
}

/**
 * Encodes the recording of a case into the results folder as `<case>.mp4` and returns that name, or none when the
 * browser kept no recording.
 */
const saveVideo = Effect.fnUntraced(function* ({ caseId, folder }: CaseFolder, recording: Option.Option<string>) {
  const path = yield* Path.Path;
  const name = `${caseId}.mp4`;

  if (Option.isNone(recording)) {
    return Option.none<string>();
  }

  yield* encodeMp4({
    source: recording.value,
    target: path.join(folder, name),
  });

  return Option.some(name);
});

/**
 * Copies the failure screenshot of a case into the results folder as `<case>.png` and returns that name, or none
 * when the browser took none.
 */
const saveScreenshot = Effect.fnUntraced(function* ({ caseId, folder }: CaseFolder, screenshot: Option.Option<string>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const name = `${caseId}.png`;

  if (Option.isNone(screenshot)) {
    return Option.none<string>();
  }

  yield* fileSystem.copyFile(screenshot.value, path.join(folder, name));

  return Option.some(name);
});

/**
 * The names of the files saved for a case, each none when the browser kept no such file.
 */
export interface CaseFiles {
  readonly screenshot: Option.Option<string>;
  readonly video: Option.Option<string>;
}

/**
 * Saves what the browser kept of a case into the results folder and returns the names of the saved files.
 */
export const saveCaseFiles = Effect.fn('saveCaseFiles')(function* (caseFolder: CaseFolder, outcome: SpecOutcome) {
  const video = yield* saveVideo(caseFolder, outcome.video);
  const screenshot = yield* saveScreenshot(caseFolder, outcome.screenshot);

  return {
    screenshot,
    video,
  };
});
