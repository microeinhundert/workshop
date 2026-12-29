import { Array, Effect, Function, Option } from 'effect';

import type { RunningApp } from '#src/features/app-update/model/app-update-settings.ts';
import { fitsBeside } from '#src/features/app-update/model/fitting-app.ts';
import { contentFolder, installedNumbers, readInstalled, type StoredProduct } from '#src/features/install/api/installed-versions.ts';
import { readHistory } from '#src/features/install/api/kept-history.ts';
import { clearInterrupted, removeVersions } from '#src/features/install/api/library-clearing.ts';
import { orUnusable } from '#src/features/install/api/library-folders.ts';
import { chooseToUpdate } from '#src/features/install/model/choose-version.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import type { VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * Removes every kept Version but the given one.
 */
export const keepOnly = Effect.fn('keepOnly')(function* (stored: StoredProduct<MacAppVersion>, staged: Option.Option<VersionNumber>) {
  const numbers = yield* installedNumbers(stored);

  const others = Array.filter(numbers, (number) => {
    return !Option.contains(staged, number);
  });

  yield* removeVersions(others);
}, orUnusable);

/**
 * Lets a kept Version go that no longer is the app its list names, with a line in the log: it is fetched anew. Nothing
 * is wrong at the source, since it was whole as it was unpacked.
 */
const changedSince = (reason: string) => {
  return Effect.logWarning('kept_version_changed').pipe(
    Effect.annotateLogs({
      reason,
    }),
    Effect.as(Option.none<MacAppVersion>()),
  );
};

/**
 * A kept Version that was looked at again, none where it no longer is the app its list names.
 */
export const inspectKept = Effect.fn('inspectKept')(function* (stored: StoredProduct<MacAppVersion>, version: MacAppVersion) {
  const content = yield* contentFolder(version.version);

  return yield* stored.inspect(content, version).pipe(
    Effect.as(Option.some(version)),
    Effect.catchTag('SourceFault', ({ message }) => {
      return changedSince(message);
    }),
  );
});

/**
 * The newer Version that an earlier opening of the app left ready, none where there is none that could still take the
 * place of the app that runs. It is looked at again, since anything may have changed it on the disk meanwhile. Whatever
 * else is kept there is removed, the app that runs itself included once it has taken its place.
 */
export const recallStaged = Effect.fn('recallStaged')(function* (stored: StoredProduct<MacAppVersion>, running: RunningApp) {
  yield* clearInterrupted();
  const kept = yield* readInstalled(stored);
  const history = yield* readHistory();
  const newest = chooseToUpdate(Array.filter(kept, fitsBeside(running)), running.version, history);

  const staged = yield* Option.match(newest, {
    onNone: Function.constant(Effect.succeedNone),
    onSome: (version) => {
      return inspectKept(stored, version);
    },
  });

  yield* keepOnly(
    stored,
    Option.map(staged, ({ version }) => {
      return version;
    }),
  );

  return staged;
});
