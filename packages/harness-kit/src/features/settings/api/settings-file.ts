import { Effect, FileSystem, Path, Schema } from 'effect';

import { type SettingsFile, SettingsFileSchema } from '#src/features/settings/model/hook-settings.ts';
import { SettingsUnreadable } from '#src/features/settings/model/settings-failures.ts';

/**
 * A settings file as its JSON text, written two spaces deep as Claude Code writes it.
 */
const SettingsJsonSchema = Schema.fromJsonString(SettingsFileSchema, {
  space: 2,
});

/**
 * Reads a settings file's text.
 */
const decodeSettings = Schema.decodeEffect(SettingsJsonSchema);

/**
 * Writes a settings file's text.
 */
const encodeSettings = Schema.encodeEffect(SettingsJsonSchema);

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
 * The settings a file holds; none yet (`{}`) when the file does not exist.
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

  return yield* decodeSettings(text).pipe(
    Effect.mapError((error) => {
      return unreadable(file, `it is not JSON with Claude Code's hook entries (${error.message})`);
    }),
  );
});

/**
 * Writes the settings to a file, creating its folder when it is missing.
 */
export const writeSettings = Effect.fn('writeSettings')(function* (file: string, settings: SettingsFile) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* Effect.orDie(encodeSettings(settings));

  const folder = fileSystem.makeDirectory(path.dirname(file), {
    recursive: true,
  });

  yield* Effect.andThen(folder, fileSystem.writeFileString(file, `${text}\n`)).pipe(
    Effect.mapError((error) => {
      return unreadable(file, error.message);
    }),
  );
});
