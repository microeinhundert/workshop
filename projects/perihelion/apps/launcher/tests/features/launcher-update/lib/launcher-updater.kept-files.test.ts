import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { encodeJson, writeFiles } from '@microeinhundert/test-kit';
import { AppStart, startApp } from '@microeinhundert/updates/mac-app';
import { INSTALL_PLATFORM } from '@microeinhundert/updates/testing';
import { Array, Effect, FileSystem, Layer, Path, Predicate, String, Struct } from 'effect';

import { launcherAppSettings } from '#src/features/launcher-update/lib/launcher-app-settings.ts';
import { LAUNCHER } from '#src/features/launcher-update/model/launcher-product.ts';
import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import { readChoice, writeChoice } from '#src/features/reports/api/kept-choice.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { type AppLauncher, appLauncher, NEWER_LAUNCHER, STAND_IN_MAC, whileOpen } from '#tests/helpers/launcher-updates.ts';

/**
 * A file with what it holds.
 */
interface OwnFile {
  readonly file: string;
  readonly text: string;
}

/**
 * The answer about reports to the letter, as every Launcher reads and writes it. An older one that is put back reads
 * what the newer one has written: this text is changed only by adding what an older one can pass over.
 */
const CHOICE = '{"areSent":true,"consentId":"0b9f1f7e-3f63-4c0f-9a53-6d6f1c1f5a10"}';

/**
 * What a person has in the folder of the Launcher beside what it keeps of itself. Tracks and Scores do not exist yet,
 * and stand here for whatever a person makes later: an update looks at none of it.
 */
const OWN_FILES = {
  'reports.json': CHOICE,
  'scores/first.json': '{"score":"mine"}',
  'stage/accepted-list.json': '{"sequence":12}',
  'stage/history.json': '{"damaged":[],"refused":["1.5.0"],"tried":[],"working":["1.4.0"]}',
  'stage/versions/1.4.0/version.json': '{"version":"1.4.0"}',
  'tracks/first.wav': 'the sound of a Track',
};

/**
 * Every file in the folder of a Launcher, in the order of their paths, but for those it keeps of itself.
 */
const ownFilesOf = Effect.fnUntraced(function* ({ folder }: AppLauncher) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const inside = yield* fileSystem.readDirectory(folder, {
    recursive: true,
  });

  const ofPerson = Array.filter(inside, Predicate.not(String.startsWith('launcher')));

  /**
   * Reads one, none where it is a folder.
   */
  const read = Effect.fnUntraced(function* (file: string) {
    const text = yield* fileSystem.readFileString(path.join(folder, file));

    const ownFile: OwnFile = {
      file,
      text,
    };

    return ownFile;
  }, Effect.option);

  const files = yield* Effect.forEach(ofPerson, read, {
    concurrency: 1,
  });

  return Array.sortWith(Array.getSomes(files), Struct.get('file'), String.Order);
});

/**
 * Opens a Launcher as the Mac does: its start first, then the Launcher until its page has answered.
 */
const openedOnce = Effect.fnUntraced(function* (launcher: AppLauncher) {
  const { folder, identity } = launcher;
  const start = yield* Effect.flatMap(launcherAppSettings, startApp).pipe(Effect.provideService(LauncherFolder, folder), Effect.provideService(ThisLauncher, identity));

  assert(AppStart.$is('Open')(start));

  yield* whileOpen(
    {
      ...launcher,
      opening: start,
    },
    Struct.get('pageAnswered'),
  );

  return start;
});

layer(Layer.provideMerge(STAND_IN_MAC, INSTALL_PLATFORM), {
  excludeTestServices: true,
})('What a person has', (it) => {
  it.effect.each([
    {
      hasToConfirm: true,
      stage: 'trial',
      what: 'an update',
    },
    {
      hasToConfirm: false,
      stage: 'refused',
      what: 'going back to the old Launcher',
    },
  ])('is the same after $what', ({ hasToConfirm, stage }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const launcher = yield* appLauncher;

      const record = yield* encodeJson({
        bundle: yield* Effect.fromOption(launcher.identity.bundle),
        version: NEWER_LAUNCHER,
      });

      yield* writeFiles(launcher.folder, {
        ...OWN_FILES,
        [`launcher/aside/${LAUNCHER.bundle}/Contents/build`]: 'the old Launcher',
        [`launcher/hand-over/${stage}.json`]: record,
      });

      const before = yield* ownFilesOf(launcher);
      const start = yield* openedOnce(launcher);
      const after = yield* ownFilesOf(launcher);
      const isChangeOver = !(yield* fileSystem.exists(path.join(launcher.folder, 'launcher', 'hand-over')));

      assert.strictEqual(start.hasToConfirm, hasToConfirm);
      assert.isTrue(isChangeOver);
      assert.lengthOf(before, 6);
      deepStrictEqual(after, before);
    });
  });

  it.effect('has the answer about reports in the same words from every Launcher', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { folder } = yield* appLauncher;

      yield* writeFiles(folder, OWN_FILES);
      const kept = yield* Effect.provideService(readChoice, LauncherFolder, folder);
      const choice = yield* Effect.fromOption(kept);

      yield* fileSystem.remove(path.join(folder, 'reports.json'));
      yield* Effect.provideService(writeChoice(choice), LauncherFolder, folder);
      const after = yield* fileSystem.readFileString(path.join(folder, 'reports.json'));

      assert.strictEqual(after, CHOICE);
    });
  });
});
