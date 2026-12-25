import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';

import { crashReportOf } from '#src/shared/api/crash-reports.ts';
import { CRASH_REPORT, CRASHED_RESULT_TEXT } from '#tests/helpers/crash-reports.ts';

/**
 * When the run started, milliseconds: after the report the test dates back, and before those it writes.
 */
const STARTED_AT = 2_000_000;

/**
 * A folder of crash reports, with the result file of a run beside them.
 */
const crashFolder = Effect.fnUntraced(function* (result: string, reports: readonly string[]) {
  const path = yield* Path.Path;
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* temporaryDirectory();
  const file = path.join(folder, 'run.result.json');

  yield* fileSystem.writeFileString(file, result);
  yield* Effect.forEach(
    reports,
    (report) => {
      return fileSystem.makeDirectory(path.join(folder, report));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return {
    file,
    folder,
  };
});

layer(NodeServices.layer)('The crash report of a run', (it) => {
  it.effect('is the one of its process written since the run started, since the system gives an id again, among those of other processes and of ensures', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const earlier = 'CrashReport-UE-Perihelion-pid-40981-F00D';
      const { file, folder } = yield* crashFolder(CRASHED_RESULT_TEXT, [earlier, CRASH_REPORT, 'CrashReport-UE-Perihelion-pid-409810-CAFE', 'EnsureReport-UE-Perihelion-pid-40981-BEEF']);

      yield* fileSystem.utimes(path.join(folder, earlier), 1000, 1000);

      const report = yield* crashReportOf(file, folder, STARTED_AT);

      assertSome(report, path.join(folder, CRASH_REPORT));
    });
  });

  it.effect('is none where the crash left only the short result file, which names no process, and where there is no folder of crash reports or no result file', () => {
    return Effect.gen(function* () {
      const short = yield* crashFolder('{"schema": 1, "exit_code": 3, "reason": "fatal_or_crash", "partial": true}', [CRASH_REPORT]);
      const whole = yield* crashFolder(CRASHED_RESULT_TEXT, [CRASH_REPORT]);
      const unnamed = yield* crashReportOf(short.file, short.folder, STARTED_AT);
      const unwritten = yield* crashReportOf(whole.file, `${whole.folder}/Crashes`, STARTED_AT);
      const unread = yield* crashReportOf(`${whole.folder}/none.result.json`, whole.folder, STARTED_AT);

      assertNone(unnamed);
      assertNone(unwritten);
      assertNone(unread);
    });
  });
});
