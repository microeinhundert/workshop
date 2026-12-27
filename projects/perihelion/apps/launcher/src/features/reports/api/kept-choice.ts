import { absentWhenMissing, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Option, Path, Schema } from 'effect';

import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * The file that keeps the choice.
 */
const CHOICE_FILE = 'reports.json';

/**
 * What the file holds.
 */
const KeptChoice = Schema.fromJsonString(
  Schema.Struct({
    areSent: Schema.Boolean,
  }),
);

/**
 * Reads what the file holds.
 */
const decodeChoice = Schema.decodeEffect(KeptChoice);

/**
 * Writes what the file holds.
 */
const encodeChoice = Schema.encodeEffect(KeptChoice);

/**
 * The path of the file in the Launcher's folder.
 */
const choiceFile = Effect.gen(function* () {
  const path = yield* Path.Path;
  const launcherFolder = yield* LauncherFolder;

  return path.join(launcherFolder, CHOICE_FILE);
});

/**
 * Whether the person agreed to send reports, none where nobody was asked. A file that cannot be read counts as that
 * too, and is logged.
 */
export const readChoice = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* choiceFile;
  const text = yield* absentWhenMissing(fileSystem.readFileString(file));

  if (Option.isNone(text)) {
    return Option.none<boolean>();
  }

  const { areSent } = yield* decodeChoice(text.value);

  return Option.some(areSent);
}).pipe(
  Effect.catch(({ _tag }) => {
    return Effect.logWarning('reports_choice_unreadable').pipe(Effect.annotateLogs('reason', _tag), Effect.as(Option.none<boolean>()));
  }),
);

/**
 * Keeps whether the person agreed to send reports.
 */
export const writeChoice = Effect.fnUntraced(function* (areSent: boolean) {
  const fileSystem = yield* FileSystem.FileSystem;
  const launcherFolder = yield* LauncherFolder;
  const file = yield* choiceFile;

  const text = yield* encodeChoice({
    areSent,
  });

  yield* fileSystem.makeDirectory(launcherFolder, {
    recursive: true,
  });
  yield* writeFileAtomic(file, text);
});

/**
 * Forgets what was kept, so that the person is asked again.
 */
export const forgetChoice = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* choiceFile;

  yield* fileSystem.remove(file, {
    force: true,
  });
});
