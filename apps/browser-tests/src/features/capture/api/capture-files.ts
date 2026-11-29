import { Array, Effect, FileSystem, Inspectable, Path, pipe, Schema, String } from 'effect';

import { type CapturedPage, CapturedPageFileSchema, MEASUREMENTS_FOLDER } from '#src/features/capture/model/captured-page.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * Writes a measurement file.
 */
const encodeCapturedPage = Schema.encodeEffect(CapturedPageFileSchema);

/**
 * Reads a measurement file.
 */
const decodeCapturedPage = Schema.decodeEffect(CapturedPageFileSchema);

/**
 * Name of the measurement file of a page or state: its name `<state>/<page>` with `--` for the slash.
 */
const measurementFile = (captured: CapturedPage) => {
  return `${pipe(captured.name, String.replaceAll('/', '--'))}.json`;
};

/**
 * Writes what a capture spec measured of one page or state into the measurements folder of its run's output.
 */
export const writeCapturedPage = Effect.fn('writeCapturedPage')(function* (output: string, captured: CapturedPage) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(output, MEASUREMENTS_FOLDER);
  const text = yield* encodeCapturedPage(captured);

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(folder, measurementFile(captured)), text);
});

/**
 * Reads every measurement file a capture spec wrote into its run's output, in the order of their names.
 */
export const readCapturedPages = Effect.fn('readCapturedPages')(function* (output: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(output, MEASUREMENTS_FOLDER);
  const files = yield* fileSystem.readDirectory(folder);

  return yield* Effect.forEach(
    Array.sort(files, String.Order),
    (file) => {
      return Effect.flatMap(fileSystem.readFileString(path.join(folder, file)), decodeCapturedPage);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Runs a step of a capture that calls Playwright or the platform and may reject; its rejection becomes a tool failure
 * naming the step.
 */
export const attempt = <Success>(step: string, evaluate: () => Promise<Success>) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return ToolFailed.make({
        message: `The capture could not ${step}: ${Inspectable.toStringUnknown(cause)}`,
        output: '',
      });
    },
    try: evaluate,
  });
};

/**
 * The size of some bytes once gzipped, as a server compresses a script or stylesheet it sends.
 */
export const gzippedSize = (bytes: Uint8Array<ArrayBuffer>) => {
  return Effect.map(
    attempt('gzip a file', () => {
      return new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    }),
    (buffer) => {
      return buffer.byteLength;
    },
  );
};
