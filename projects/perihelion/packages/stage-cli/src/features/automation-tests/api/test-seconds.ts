import { writeFileAtomic } from '@microeinhundert/effect-kit';
import { Array, Boolean, Effect, FileSystem, Function, Path, Record, Schema, Struct } from 'effect';

import { TestSecondsUnusable } from '#src/features/automation-tests/model/automation-failures.ts';
import { type AutomationReport, holdsTest, secondsOf } from '#src/features/automation-tests/model/automation-report.ts';
import { TestSeconds } from '#src/features/automation-tests/model/test-seconds.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';

/**
 * The seconds of some tests as the text of their file.
 */
const TestSecondsText = Schema.fromJsonString(TestSeconds);

/**
 * Reads the seconds of some tests from the text of their file.
 */
const decodeSeconds = Schema.decodeEffect(TestSecondsText);

/**
 * Writes the seconds of some tests as the text of their file.
 */
const encodeSeconds = Schema.encodeEffect(TestSecondsText);

/**
 * The seconds of no test.
 */
const NONE_KNOWN: TestSeconds = {};

/**
 * Writes the seconds of some tests into a file, whose folder it creates.
 * Fails with `TestSecondsUnusable`, naming the file and the cause, where it cannot.
 */
const writeSeconds = Effect.fnUntraced(
  function* (file: string, seconds: TestSeconds) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const text = yield* encodeSeconds(seconds);

    yield* fileSystem.makeDirectory(path.dirname(file), {
      recursive: true,
    });
    yield* writeFileAtomic(file, text);
  },
  (effect, file) => {
    return Effect.mapError(effect, (cause) => {
      return TestSecondsUnusable.make({
        message: `How long the Automation tests take could not be written to ${file}: ${cause.message}`,
      });
    });
  },
);

/**
 * Reads the seconds of some tests from a file: of none where there is no such file, or it holds something else.
 * Fails with `TestSecondsUnusable`, naming the file and the cause, where it cannot be read.
 */
const readSeconds = Effect.fnUntraced(
  function* (file: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const text = yield* fileSystem.readFileString(file);

    return yield* decodeSeconds(text);
  },
  Effect.catchTag('SchemaError', Function.constant(Effect.succeed(NONE_KNOWN))),
  Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeed(NONE_KNOWN))),
  (effect, file) => {
    return Effect.mapError(effect, (cause) => {
      return TestSecondsUnusable.make({
        message: `How long the Automation tests took could not be read from ${file}: ${cause.message}`,
      });
    });
  },
);

/**
 * How long each Automation test took the last time on this host, in whichever checkout: of none
 * where nothing is remembered or it cannot be read, since it only evens out the parts.
 */
export const rememberedSeconds = Effect.fn('rememberedSeconds')((stage: ProjectLayout) => {
  return readSeconds(stage.rememberedSeconds).pipe(Effect.orElseSucceed(Function.constant(NONE_KNOWN)));
});

/**
 * Writes the seconds the parts of a run are dealt their tests by into the checkout. Each part deals
 * for itself, so all must read the same: what the host remembers may change as another checkout's run ends.
 */
export const dealBy = (stage: ProjectLayout, seconds: TestSeconds) => {
  return writeSeconds(stage.dealtSeconds, seconds);
};

/**
 * Remembers how long the tests of a report took beside what is remembered of the others. After
 * a run of every test a test that the report does not hold is gone, and is forgotten; but a report
 * of none comes from a stage that did not load its tests, and says nothing of them.
 */
export const rememberSeconds = Effect.fn('rememberSeconds')(function* (stage: ProjectLayout, report: AutomationReport, isOfEveryTest: boolean) {
  const known = yield* readSeconds(stage.rememberedSeconds);
  const keepsAll = Boolean.some([!isOfEveryTest, Array.isReadonlyArrayEmpty(report.tests)]);

  const kept = Record.filter(known, (_seconds, name) => {
    return keepsAll || holdsTest(report, name);
  });

  yield* writeSeconds(stage.rememberedSeconds, Struct.assign(kept, secondsOf(report)));
});
