import { Effect, FileSystem, Option, Path, pipe, String } from 'effect';

import type { CaseId } from '#src/features/plan/model/case-id.ts';
import type { SpecOutcome } from '#src/features/run/model/spec-outcome.ts';

/**
 * Where the files of one case go: the results folder and the case whose name they carry.
 */
interface CaseFolder {
  readonly caseId: CaseId;
  readonly folder: string;
}

/**
 * Copies a file the browser kept into the results folder as `<case><extension>` and returns that name, or none when
 * the browser kept no such file.
 */
const saveFile = Effect.fnUntraced(function* ({ caseId, folder }: CaseFolder, kept: Option.Option<string>, extension: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const name = pipe(caseId, String.concat(extension));

  if (Option.isNone(kept)) {
    return Option.none<string>();
  }

  yield* fileSystem.copyFile(kept.value, path.join(folder, name));

  return Option.some(name);
});

/**
 * The names of the files saved for a case, each none when the browser kept no such file.
 */
export interface CaseFiles {
  readonly screenshot: Option.Option<string>;
  readonly trace: Option.Option<string>;
}

/**
 * Saves what the browser kept of a case into the results folder, the Playwright trace as `<case>.zip` and the
 * screenshot of a failure as `<case>.png`, and returns the names of the saved files.
 */
export const saveCaseFiles = Effect.fn('saveCaseFiles')(function* (caseFolder: CaseFolder, outcome: SpecOutcome) {
  const trace = yield* saveFile(caseFolder, outcome.trace, '.zip');
  const screenshot = yield* saveFile(caseFolder, outcome.screenshot, '.png');

  return {
    screenshot,
    trace,
  };
});
