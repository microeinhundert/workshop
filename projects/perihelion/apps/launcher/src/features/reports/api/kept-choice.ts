import { absentWhenMissing, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Option, Path, Schema } from 'effect';

import { ConsentIdSchema } from '#src/features/reports/model/reports-standing.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * The file that keeps the choice.
 */
const CHOICE_FILE = 'reports.json';

/**
 * The choice as it is kept: whether the person agreed to send reports, and the id of a yes. A Launcher that knew of no
 * ids kept a yes without one.
 */
const KeptChoice = Schema.Struct({
  areSent: Schema.Boolean,
  consentId: Schema.optionalKey(ConsentIdSchema),
});

/**
 * The choice as it is kept.
 */
export type KeptChoice = typeof KeptChoice.Type;

/**
 * What the file holds.
 */
const ChoiceText = Schema.fromJsonString(KeptChoice);

/**
 * Reads what the file holds.
 */
const decodeChoice = Schema.decodeEffect(ChoiceText);

/**
 * Writes what the file holds.
 */
const encodeChoice = Schema.encodeEffect(ChoiceText);

/**
 * The path of the file in the Launcher's folder.
 */
const choiceFile = Effect.gen(function* () {
  const path = yield* Path.Path;
  const launcherFolder = yield* LauncherFolder;

  return path.join(launcherFolder, CHOICE_FILE);
});

/**
 * The choice that was kept, none where nobody was asked. A file that cannot be read counts as that too, and is logged.
 */
export const readChoice = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* choiceFile;
  const text = yield* absentWhenMissing(fileSystem.readFileString(file));

  return yield* Effect.transposeOption(Option.map(text, decodeChoice));
}).pipe(
  Effect.catch(({ _tag }) => {
    return Effect.logWarning('reports_choice_unreadable').pipe(Effect.annotateLogs('reason', _tag), Effect.as(Option.none<KeptChoice>()));
  }),
);

/**
 * Keeps the choice.
 */
export const writeChoice = Effect.fnUntraced(function* (choice: KeptChoice) {
  const fileSystem = yield* FileSystem.FileSystem;
  const launcherFolder = yield* LauncherFolder;
  const file = yield* choiceFile;
  const text = yield* encodeChoice(choice);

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
