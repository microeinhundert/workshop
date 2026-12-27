import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Array, Console, Effect, FileSystem, Option, Path } from 'effect';

import { downloadArchive } from '#src/features/plugin/api/plugin-download.ts';
import { applyPatch, unpackEntries } from '#src/features/plugin/api/plugin-tools.ts';
import { KEPT_ENTRIES, type PluginArchive } from '#src/features/plugin/model/sentry-plugin.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * The name of the file in the plugin's folder that says what the plugin was made of.
 */
const RECEIPT = 'fetched.txt';

/**
 * The places of the plugin below the stage's root.
 */
interface PluginPlaces {
  readonly archive: string;
  /**
   * The folder it is set up in, on the same disk as its own, so that it moves there whole.
   */
  readonly arrival: string;
  /**
   * The folder the plugin that was there waits in while the new one takes its place, where Unreal looks for none.
   */
  readonly earlier: string;
  /**
   * The folder Unreal finds it in.
   */
  readonly folder: string;
  readonly patch: string;
  readonly unpacked: string;
}

/**
 * The places of the plugin of this stage.
 */
const pluginPlaces = Effect.gen(function* () {
  const path = yield* Path.Path;
  const { root } = yield* StageProject;
  const arrival = path.join(root, 'Intermediate/SentryPlugin');

  const places: PluginPlaces = {
    archive: path.join(arrival, 'plugin.zip'),
    arrival,
    earlier: path.join(root, 'Intermediate/SentryPlugin.earlier'),
    folder: path.join(root, 'Plugins/Sentry'),
    patch: path.join(root, 'tooling/sentry/sentry-unreal.patch'),
    unpacked: path.join(arrival, 'Sentry'),
  };

  return places;
});

/**
 * Removes a folder with all it holds, if it is there.
 */
const clear = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.remove(folder, {
    force: true,
    recursive: true,
  });
});

/**
 * Sets the plugin up in the folder it arrives in.
 */
const assemble = Effect.fnUntraced(function* (archive: PluginArchive, places: PluginPlaces) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.makeDirectory(places.unpacked, {
    recursive: true,
  });
  yield* downloadArchive(archive, places.archive);
  yield* unpackEntries(places.archive, places.unpacked, KEPT_ENTRIES);
  yield* applyPatch(places.patch, places.unpacked);
});

/**
 * Puts the plugin that was set aside back in its place where there is none, and removes it where there is one.
 */
const putBack = Effect.fnUntraced(function* ({ earlier, folder }: PluginPlaces) {
  const fileSystem = yield* FileSystem.FileSystem;
  const isInPlace = yield* fileSystem.exists(folder);

  if (isInPlace) {
    return yield* clear(earlier);
  }

  // Where none was set aside, there is none to put back.
  yield* absentWhenMissing(fileSystem.rename(earlier, folder));
});

/**
 * Puts the new plugin where Unreal finds it. The one that was there moves aside first and goes once the new one is in
 * its place, or moves back where that fails. A stop waits for the end of it, and what a run leaves that is ended by
 * force between the two moves, the next one puts back (`putBack`).
 */
const swapIn = Effect.fnUntraced(function* (places: PluginPlaces) {
  const fileSystem = yield* FileSystem.FileSystem;
  const { earlier, folder, unpacked } = places;

  yield* absentWhenMissing(fileSystem.rename(folder, earlier));
  yield* Effect.ensuring(fileSystem.rename(unpacked, folder), Effect.ignore(putBack(places)));
}, Effect.uninterruptible);

/**
 * Finishes the plugin with its receipt and puts it in its place.
 */
const moveIn = Effect.fnUntraced(function* (places: PluginPlaces, receipt: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.writeFileString(path.join(places.unpacked, RECEIPT), receipt);
  yield* swapIn(places);
});

/**
 * Tidies up after a run that was ended by force: its archive goes, and the plugin it had set aside comes back.
 */
const recover = Effect.fnUntraced(function* (places: PluginPlaces) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* clear(places.arrival);
  yield* fileSystem.makeDirectory(path.dirname(places.folder), {
    recursive: true,
  });
  yield* putBack(places);
});

/**
 * The receipt of the plugin made of an archive: which archive, which entries of it and which patch.
 */
const receiptOf = Effect.fnUntraced(function* (archive: PluginArchive, { patch }: PluginPlaces) {
  const fileSystem = yield* FileSystem.FileSystem;
  const changes = yield* fileSystem.readFileString(patch);

  return Array.join([archive.version, archive.sha256, ...KEPT_ENTRIES, changes], '\n');
});

/**
 * Whether the plugin in its place carries a receipt.
 */
const carries = Effect.fnUntraced(function* ({ folder }: PluginPlaces, receipt: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const held = yield* absentWhenMissing(fileSystem.readFileString(path.join(folder, RECEIPT)));

  return Option.contains(held, receipt);
});

/**
 * Puts Sentry's plugin into the stage's project, patched as the stage needs it, unless it is there already, made of the
 * same archive, the same entries of it and the same patch. Whatever comes of it, the archive is removed. Fails with
 * `PluginUnreachable`, `PluginArchiveRefused` or `PluginUnusable`, and then leaves the plugin that was there. A
 * checkout takes one such run at a time.
 */
export const fetchPlugin = Effect.fn('fetchPlugin')(function* (archive: PluginArchive) {
  const places = yield* pluginPlaces;

  yield* recover(places);

  const receipt = yield* receiptOf(archive, places);
  const isInPlace = yield* carries(places, receipt);

  if (isInPlace) {
    return yield* Console.log(`${places.folder} holds Sentry's plugin ${archive.version} already`);
  }

  yield* assemble(archive, places).pipe(Effect.andThen(moveIn(places, receipt)), Effect.ensuring(Effect.ignore(clear(places.arrival))));
  yield* Console.log(`fetched Sentry's plugin ${archive.version} into ${places.folder}`);
});
