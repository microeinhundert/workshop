import { Effect, FileSystem, Path, Schema } from 'effect';

import { type SettingsFile, SettingsFileSchema } from '#src/features/settings/model/hook-settings.ts';
import { orderedLike } from '#src/features/settings/model/key-order.ts';
import { SettingsUnreadable } from '#src/features/settings/model/settings-failures.ts';

/**
 * A settings file's JSON text as the JSON it holds, its keys in the file's order, written two spaces deep as Claude
 * Code writes it.
 */
const JsonTextSchema = Schema.fromJsonString(Schema.Json, {
  space: 2,
});

/**
 * Reads a settings file's text as JSON.
 */
const decodeJson = Schema.decodeEffect(JsonTextSchema);

/**
 * Writes JSON as a settings file's text.
 */
const encodeJson = Schema.encodeEffect(JsonTextSchema);

/**
 * Reads the settings a file's JSON holds.
 */
const decodeSettings = Schema.decodeUnknownEffect(SettingsFileSchema);

/**
 * Writes settings as JSON, the fields of its Schema first.
 */
const encodeSettings = Schema.encodeEffect(SettingsFileSchema);

/**
 * A settings file as it was read: the settings it holds and its JSON, whose key order a write keeps.
 */
export interface SettingsRead {
  readonly json: Schema.Json;
  readonly settings: SettingsFile;
}

/**
 * The failure for the given settings file, with the given problem.
 */
const unreadable = (file: string, problem: string) => {
  return SettingsUnreadable.make({
    file,
    message: `The settings file ${file} cannot be used: ${problem}. Correct it by hand, then run \`harness-kit settings sync\` again.`,
  });
};

/**
 * The settings a file holds, with its JSON; none yet (`{}`) when the file does not exist.
 */
export const readSettings = Effect.fn('readSettings')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* fileSystem.readFileString(file).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed('{}');
    }),
    Effect.mapError((error) => {
      return unreadable(file, error.message);
    }),
  );

  /**
   * The failure for text that does not hold settings.
   */
  const notSettings = (error: Schema.SchemaError) => {
    return unreadable(file, `it is not JSON with Claude Code's hook entries (${error.message})`);
  };

  const json = yield* decodeJson(text).pipe(Effect.mapError(notSettings));
  const settings = yield* decodeSettings(json).pipe(Effect.mapError(notSettings));

  const read: SettingsRead = {
    json,
    settings,
  };

  return read;
});

/**
 * Writes the settings to a file, creating its folder when it is missing, with their keys in the order of the JSON the
 * file held (`orderedLike`), so a sync changes only what it changes.
 */
export const writeSettings = Effect.fn('writeSettings')(function* (file: string, settings: SettingsFile, previous: Schema.Json) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const json = yield* Effect.orDie(encodeSettings(settings));
  const text = yield* Effect.orDie(encodeJson(orderedLike(previous, json)));

  const folder = fileSystem.makeDirectory(path.dirname(file), {
    recursive: true,
  });

  yield* Effect.andThen(folder, fileSystem.writeFileString(file, `${text}\n`)).pipe(
    Effect.mapError((error) => {
      return unreadable(file, error.message);
    }),
  );
});
