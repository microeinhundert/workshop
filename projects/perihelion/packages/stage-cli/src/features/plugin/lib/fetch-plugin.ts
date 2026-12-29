import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Array, Console, Effect, FileSystem, Option, Path } from 'effect';

import { downloadArchive } from '#src/features/plugin/api/plugin-download.ts';
import { applyPatch, unpackEntries } from '#src/features/plugin/api/plugin-tools.ts';
import { type PluginPin, pluginTitle } from '#src/features/plugin/model/plugin-pin.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * The name of the file in a plugin's folder that says what the plugin was made of.
 */
const RECEIPT = 'fetched.txt';

/**
 * The places of a plugin below the stage's root, which its name alone gives, so no plugin touches another's.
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
  readonly patch: Option.Option<string>;
  readonly unpacked: string;
}

/**
 * The places of a plugin of this stage.
 */
const placesOf = Effect.fnUntraced(function* ({ name, patch }: PluginPin) {
  const path = yield* Path.Path;
  const { root } = yield* StageProject;
  const arrival = path.join(root, 'Intermediate', `${name}Plugin`);

  const places: PluginPlaces = {
    archive: path.join(arrival, 'plugin.zip'),
    arrival,
    earlier: `${arrival}.earlier`,
    folder: path.join(root, 'Plugins', name),
    patch: Option.map(patch, (file) => {
      return path.join(root, file);
    }),
    unpacked: path.join(arrival, name),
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
 * Sets a plugin up in the folder it arrives in.
 */
const assemble = Effect.fnUntraced(function* (pin: PluginPin, { archive, patch, unpacked }: PluginPlaces) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.makeDirectory(unpacked, {
    recursive: true,
  });
  yield* downloadArchive(pin, archive);
  yield* unpackEntries(pin, archive, unpacked);

  if (Option.isSome(patch)) {
    yield* applyPatch(pin, patch.value, unpacked);
  }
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
 * Finishes a plugin with its receipt and puts it in its place.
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
 * The receipt of a plugin: which archive it is made of, which entries of that and which patch.
 */
const receiptOf = Effect.fnUntraced(function* ({ entries, sha256, version }: PluginPin, { patch }: PluginPlaces) {
  const fileSystem = yield* FileSystem.FileSystem;

  const made = [version, sha256, ...entries];

  if (Option.isNone(patch)) {
    return Array.join(made, '\n');
  }

  const changes = yield* fileSystem.readFileString(patch.value);

  return Array.join([...made, changes], '\n');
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
 * Puts a pinned plugin into the stage's project, patched as the stage needs it, unless it is there
 * already, made of the same archive, the same entries of it and the same patch. Whatever comes of it,
 * the archive is removed. Fails with `PluginUnreachable`, `PluginArchiveRefused` or `PluginUnusable`,
 * and then leaves the plugin that was there. A checkout takes one such run of a plugin at a time.
 */
export const fetchPlugin = Effect.fn('fetchPlugin')(function* (pin: PluginPin) {
  const places = yield* placesOf(pin);

  yield* recover(places);

  const receipt = yield* receiptOf(pin, places);
  const isInPlace = yield* carries(places, receipt);

  if (isInPlace) {
    return yield* Console.log(`${places.folder} holds ${pluginTitle(pin)} already`);
  }

  yield* assemble(pin, places).pipe(Effect.andThen(moveIn(places, receipt)), Effect.ensuring(Effect.ignore(clear(places.arrival))));
  yield* Console.log(`fetched ${pluginTitle(pin)} into ${places.folder}`);
});
