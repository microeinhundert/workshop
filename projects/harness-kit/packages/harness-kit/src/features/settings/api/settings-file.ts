import { absentWhenMissing, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Effect, Equivalence, FileSystem, Function, Option, Path, type PlatformError, Schema } from 'effect';

import { type SettingsFile, SettingsFileSchema } from '#src/features/settings/model/hook-settings.ts';
import { orderedLike } from '#src/features/settings/model/key-order.ts';
import { SettingsChangedMeanwhile, SettingsUnreadable } from '#src/features/settings/model/settings-failures.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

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
  /**
   * The file's text; none when the file did not exist. A write compares it with the file as it then stands.
   */
  readonly text: Option.Option<string>;
}

/**
 * The failure for the given settings file, with the given problem.
 */
const unreadable = (file: string, problem: string) => {
  return SettingsUnreadable.make({
    file,
    message: `The settings file ${shownName(file)} cannot be used: ${problem}. Correct it by hand, then run \`harness-kit settings sync\` again.`,
  });
};

/**
 * The text of a settings file; none when the file does not exist.
 */
const settingsText = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.readFileString(file).pipe(
    Effect.asSome,
    Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)),
    Effect.mapError((error) => {
      return unreadable(file, error.message);
    }),
  );
});

/**
 * The JSON text of a file that holds no settings yet.
 */
const NO_SETTINGS = '{}';

/**
 * The settings a file holds, with its JSON and its text; none yet (`{}`) when the file does not exist.
 */
export const readSettings = Effect.fn('readSettings')(function* (file: string) {
  const found = yield* settingsText(file);
  const text = Option.getOrElse(found, Function.constant(NO_SETTINGS));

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
    text: found,
  };

  return read;
});

/**
 * Whether two texts of a settings file, none for a file that does not exist, are the same.
 */
const sameText = Option.makeEquivalence(Equivalence.String);

/**
 * The file a write of the settings file replaces: the file a symbolic link at its place names (a settings file kept
 * in a dotfiles folder), so the link stays and the file it names gets the text, also where that file does not exist
 * yet (the link's target, relative to the link's folder, then the file it names in turn); the file itself where it is
 * no link or does not exist yet.
 */
const writtenFile = Effect.fnUntraced(function* (file: string): Effect.fn.Return<string, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const real = yield* absentWhenMissing(fileSystem.realPath(file));

  if (Option.isSome(real)) {
    return real.value;
  }

  const target = yield* absentWhenMissing(fileSystem.readLink(file));

  return yield* Option.match(target, {
    onNone: Function.constant(Effect.succeed(file)),
    onSome: (named) => {
      return writtenFile(path.resolve(path.dirname(file), named));
    },
  });
});

/**
 * Writes the settings to a file, creating its folder when it is missing, with their keys in the order of the JSON the
 * file held (`orderedLike`), so a sync changes only what it changes. The write is atomic (`writeFileAtomic`): Claude
 * Code, which reads the file while sessions run and loads no hook from one it cannot parse, sees the old settings or
 * the new ones, never a part of either. A settings file that is a symbolic link is written through, also when the file
 * it names does not exist yet ({@link writtenFile}). A file whose text is no longer what `previous` read, because
 * Claude Code or a person wrote it meanwhile, is not written over and the write fails with `SettingsChangedMeanwhile`,
 * saying to run the sync again; the text is compared right before the rename, not with it, so a write that lands
 * between the two is still replaced.
 */
export const writeSettings = Effect.fn('writeSettings')(function* (file: string, settings: SettingsFile, previous: SettingsRead) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const json = yield* Effect.orDie(encodeSettings(settings));
  const text = yield* Effect.orDie(encodeJson(orderedLike(previous.json, json)));
  const current = yield* settingsText(file);

  if (!sameText(current, previous.text)) {
    return yield* SettingsChangedMeanwhile.make({
      file,
      message: `The settings file ${shownName(file)} changed while harness-kit synced it, so it was not written over. Run \`harness-kit settings sync\` again.`,
    });
  }

  /**
   * Writes the text to where the file really is, its folder made first.
   */
  const written = Effect.gen(function* () {
    const real = yield* writtenFile(file);

    yield* fileSystem.makeDirectory(path.dirname(real), {
      recursive: true,
    });

    return yield* writeFileAtomic(real, `${text}\n`);
  });

  return yield* Effect.mapError(written, (error) => {
    return unreadable(file, error.message);
  });
});
