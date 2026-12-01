import { Array, ByteSize, Context, Effect, FileSystem, Layer, Option, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { findCheckout } from '#src/features/session/api/git-checkout.ts';
import { type EntryPlace, FOLDER_MODE, foldersTrusted, placeOf, requireUsable, type SessionCall, type StateServices, trusted } from '#src/features/session/api/state-entry.ts';

/**
 * Whether the entry and every folder above it exist and the kit may use them.
 */
const present = Effect.fnUntraced(function* (place: EntryPlace) {
  const folders = yield* foldersTrusted(place);

  return folders && (yield* trusted(place.entry, 'File'));
});

/**
 * Creates one folder of an entry if it is missing, owner-only, and checks it.
 */
const makeFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.makeDirectory(folder, {
    mode: FOLDER_MODE,
    recursive: true,
  });

  return yield* trusted(folder, 'Directory');
});

/**
 * The most a state entry is read of: its entries are a fingerprint or a Touch, far smaller; a larger file is no entry
 * the kit wrote, and its cut text matches nothing the kit compares it with.
 */
const MAX_ENTRY_SIZE = ByteSize.kibibytes(64);

/**
 * How many bytes of an entry of the given size are read: all of it, up to {@link MAX_ENTRY_SIZE}. The bound keeps the
 * count a safe integer, so the conversion to a number cannot fail.
 */
const readLength = (size: ByteSize.ByteSize) => {
  return ByteSize.toNumberUnsafe(ByteSize.min(size, MAX_ENTRY_SIZE));
};

/**
 * The text of a state file, read through a descriptor opened without following a symbolic link, so a link swapped in
 * after the entry was checked is refused by the operating system, and checked again on the descriptor itself.
 */
const readEntry = Effect.fnUntraced(function* (entry: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const file = yield* fileSystem.open(entry, {
    flag: 'r',
    noFollow: true,
  });

  const info = yield* file.stat;
  yield* requireUsable(entry, info, 'File');
  const bytes = yield* file.readAlloc(readLength(info.size));

  return new TextDecoder().decode(
    Option.getOrElse(bytes, () => {
      return new Uint8Array();
    }),
  );
}, Effect.scoped);

/**
 * The text of a state entry of the call's session, by its name; none when it was never written.
 */
const read = Effect.fnUntraced(function* (call: SessionCall, name: string) {
  const place = yield* placeOf(call, name);
  const found = yield* present(place);

  if (!found) {
    return Option.none<string>();
  }

  return yield* Effect.asSome(readEntry(place.entry));
});

/**
 * Writes a state entry of the call's session atomically: into a temporary file in the session's folder, then renamed
 * over the entry, so a reader sees the old text or the new one, never a part of either. The folders are created first,
 * each checked before the next, and an entry the kit may not use is refused, never written through.
 */
const write = Effect.fnUntraced(function* (call: SessionCall, name: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const place = yield* placeOf(call, name);

  yield* Effect.forEach(place.folders, makeFolder, {
    concurrency: 1,
    discard: true,
  });

  yield* trusted(place.entry, 'File');

  const temporary = yield* fileSystem.makeTempFileScoped({
    directory: place.session,
  });

  yield* fileSystem.writeFileString(temporary, text);
  yield* fileSystem.rename(temporary, place.entry);
}, Effect.scoped);

/**
 * Removes a state entry of the call's session, if it was written.
 */
const remove = Effect.fnUntraced(function* (call: SessionCall, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const place = yield* placeOf(call, name);

  if (yield* present(place)) {
    yield* fileSystem.remove(place.entry);
  }
});

/**
 * The texts of every entry in a folder of the call's session state, by the folder's name; none when it was never
 * written.
 */
const list = Effect.fnUntraced(function* (call: SessionCall, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const place = yield* placeOf(call, folder);

  const names = yield* fileSystem.readDirectory(place.entry).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed<readonly string[]>([]);
    }),
  );

  const texts = yield* Effect.forEach(
    names,
    (name) => {
      return read(call, path.join(folder, name));
    },
    {
      concurrency: 'unbounded',
    },
  );

  return Array.getSomes(texts);
});

/**
 * The session's own state folder, for messages and tests.
 */
const folderOf = (call: SessionCall) => {
  return Effect.map(placeOf(call, '.'), (place) => {
    return place.session;
  });
};

/**
 * The SHA-256 digest of a text, in hexadecimal: a fixed-length name for state that a text identifies.
 */
const fingerprint = (text: string) => {
  return Digest.Digest.use((digest) => {
    return digest.digestHex(Digest.sha256, new TextEncoder().encode(text));
  });
};

/**
 * The session state on the services the layer is built with.
 */
const make = Effect.gen(function* () {
  const services = yield* Effect.map(Effect.context<StateServices>(), Context.pick(Digest.Digest, FileSystem.FileSystem, Path.Path));

  return {
    checkout: (folder: string) => {
      return Effect.provideContext(findCheckout(folder), services);
    },
    fingerprint: (text: string) => {
      return Effect.provideContext(fingerprint(text), services);
    },
    folder: (call: SessionCall) => {
      return Effect.provideContext(folderOf(call), services);
    },
    list: (call: SessionCall, folder: string) => {
      return Effect.provideContext(list(call, folder), services);
    },
    read: (call: SessionCall, name: string) => {
      return Effect.provideContext(read(call, name), services);
    },
    remove: (call: SessionCall, name: string) => {
      return Effect.provideContext(remove(call, name), services);
    },
    write: (call: SessionCall, name: string, text: string) => {
      return Effect.provideContext(write(call, name, text), services);
    },
  };
});

/**
 * The state each session keeps between hook calls, such as its Touches and the fingerprint each stop check last blocked
 * on, as text entries by name (`touches/<file>`, `stop/<check>`). It lives in `.git/harness-kit/<session>/` of the
 * session's working copy (`CLAUDE_PROJECT_DIR`, else the call's folder), which is each worktree's own git dir, and
 * outside a repository in `$TMPDIR/harness-kit/<hash of the folder>/<session>/`. The session id is made safe with
 * `stateName`; folders are owner-only; every write is atomic; and an entry that is a symbolic link or owned by another
 * user is refused with `StateEntryRefused`, never read or written through. It also finds the working copy a folder lies
 * in (`checkout`) and fingerprints the texts state is named or compared by (`fingerprint`).
 */
export class SessionState extends Context.Service<SessionState>()('@microeinhundert/harness-kit/features/session/api/session-state/SessionState', {
  make,
}) {
  /**
   * The session state on the file system, paths and digest the layer is given.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
