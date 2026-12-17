import { Effect, FileSystem, Function, Option, Path, Schema } from 'effect';

import { BaselineInvalid } from '#src/features/baseline/api/baseline-failures.ts';
import { type Baseline, BaselineSchema } from '#src/features/baseline/model/baseline.ts';

/**
 * A baseline as the text of its file: JSON indented by two spaces.
 */
const BaselineTextSchema = Schema.fromJsonString(BaselineSchema, {
  space: 2,
});

/**
 * Decodes the text of a baseline file.
 */
const decodeBaselineText = Schema.decodeEffect(BaselineTextSchema);

/**
 * Encodes a baseline as the text of its file, without its closing line break.
 */
export const baselineText = Schema.encodeEffect(BaselineTextSchema);

/**
 * The baseline the file at the path holds; an empty one when there is no such file, so a repository without Violations
 * needs none. Fails with `BaselineInvalid` when the file holds no baseline.
 */
export const readBaseline = Effect.fn('readBaseline')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

  if (Option.isNone(text)) {
    const empty: Baseline = {};

    return empty;
  }

  return yield* decodeBaselineText(text.value).pipe(
    Effect.mapError((error) => {
      return BaselineInvalid.make({
        file,
        fix: `Correct ${file} to hold the subjects of the known Violations as lists of strings by entry id, or delete it and run \`workspace-checks baseline sync\`.`,
        message: `The baseline ${file} does not hold a baseline: ${error.message}`,
      });
    }),
  );
});

/**
 * Writes the baseline to the file at the path, creating its folder: JSON indented by two spaces and ended by a line
 * break, in the baseline's order.
 */
export const writeBaseline = Effect.fn('writeBaseline')(function* (file: string, baseline: Baseline) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* baselineText(baseline);

  yield* fileSystem.makeDirectory(path.dirname(file), {
    recursive: true,
  });

  yield* fileSystem.writeFileString(file, `${text}\n`);
});
