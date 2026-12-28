import { absentWhenMissing, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Array, ByteSize, Context, Effect, FileSystem, Layer, Option, Path, Predicate } from 'effect';
import { Digest } from 'effect/crypto';

import { findCheckout } from '#src/features/session/api/git-checkout.ts';
import { type EntryPlace, foldersTrusted, makeFolders, placeOf, requireUsable, type SessionCall, sharedPlace, type StateServices, trusted } from '#src/features/session/api/state-entry.ts';
import { sweepSessions } from '#src/features/session/api/state-sweep.ts';
import { keyedName } from '#src/features/session/model/keyed-name.ts';

/**
 * Whether the entry and every folder above it exist and the kit may use them.
 */
const present = Effect.fnUntraced(function* (place: EntryPlace) {
  const folders = yield* foldersTrusted(place);

  return folders && (yield* trusted(place.entry, 'File'));
});

/**
 * The most a state entry is read of: an entry is a fingerprint or a Touch, far smaller, or a shell mark, which lists
 * the changed files of a working copy and can approach this size (`takeMark` takes none that would pass it); a larger
 * file is no entry the kit wrote, and its cut text matches nothing the kit compares it with.
 */
export const MAX_ENTRY_SIZE = ByteSize.kibibytes(64);

/**
 * How many bytes of an entry of the given size are read: all of it, up to {@link MAX_ENTRY_SIZE}. The bound keeps the
 * count a safe integer, so the conversion to a number cannot fail.
 */
const readLength = (size: ByteSize.ByteSize) => {
  return ByteSize.toNumberUnsafe(ByteSize.min(size, MAX_ENTRY_SIZE));
};

/**
 * The text of an entry as the session state reads it: the first {@link MAX_ENTRY_SIZE} bytes of the text, all of a
 * shorter one. The file system's session state reads that much of a file; the in-memory one cuts what it holds the same
 * way, so a test sees what a run does.
 */
export const readableText = (text: string) => {
  const bytes = new TextEncoder().encode(text);

  return new TextDecoder().decode(bytes.subarray(0, readLength(ByteSize.bytes(bytes.length))));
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
  const place = yield* placeOf(call, name);

  yield* makeFolders(place);
  yield* trusted(place.entry, 'File');

  yield* writeFileAtomic(place.entry, text, {
    directory: place.session,
  });
});

/**
 * Creates the entry at the place, empty, unless it is there: true for the one caller that made it, false for every
 * other, also of calls at once, since the operating system creates it exclusively. The folders are created first, each
 * checked before the next.
 */
const createOnce = Effect.fnUntraced(function* (place: EntryPlace) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* makeFolders(place);

  return yield* fileSystem
    .writeFileString(place.entry, '', {
      flag: 'wx',
    })
    .pipe(
      Effect.as(true),
      Effect.catchReason('PlatformError', 'AlreadyExists', () => {
        return Effect.succeed(false);
      }),
    );
});

/**
 * Claims a state entry of the call's session, by its name ({@link createOnce}).
 */
const once = Effect.fnUntraced(function* (call: SessionCall, name: string) {
  const place = yield* placeOf(call, name);

  return yield* createOnce(place);
});

/**
 * Claims an entry every session of the checkout with the given git dir shares, by its name ({@link createOnce}).
 */
const claim = Effect.fnUntraced(function* (gitDir: string, name: string) {
  const path = yield* Path.Path;

  return yield* createOnce(sharedPlace(path, gitDir, name));
});

/**
 * Whether an entry every session of the checkout with the given git dir shares was claimed.
 */
const isClaimed = Effect.fnUntraced(function* (gitDir: string, name: string) {
  const path = yield* Path.Path;

  return yield* present(sharedPlace(path, gitDir, name));
});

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
 * How many entries of a listed folder are open at once, so a folder of any size stays far below the limit of open
 * files a process has (256 by default on macOS).
 */
const LIST_CONCURRENCY = 16;

/**
 * The texts of every entry in a folder of the call's session state, by the folder's name; none when it was never
 * written. The session's place is resolved and the folders above the entries are checked once for the whole listing;
 * each entry is then checked and read by itself, a few at a time ({@link LIST_CONCURRENCY}).
 */
const list = Effect.fnUntraced(function* (call: SessionCall, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const place = yield* placeOf(call, folder);
  const listed = (yield* foldersTrusted(place)) && (yield* trusted(place.entry, 'Directory'));

  if (!listed) {
    return Array.empty<string>();
  }

  // A folder removed since it was checked lists nothing.
  const names = yield* Effect.map(absentWhenMissing(fileSystem.readDirectory(place.entry)), Option.getOrElse(Array.empty<string>));

  const texts = yield* Effect.forEach(
    names,
    (name) => {
      const entry = path.join(place.entry, name);

      return Effect.flatMap(trusted(entry, 'File'), (found) => {
        if (!found) {
          return Effect.succeedNone;
        }

        return Effect.asSome(readEntry(entry));
      });
    },
    {
      concurrency: LIST_CONCURRENCY,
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
 * What a fingerprint is taken of: a text, or a file's contents as they are.
 */
type Fingerprinted = string | Uint8Array;

/**
 * The bytes a fingerprint is taken of.
 */
const contentBytes = (content: Fingerprinted) => {
  if (Predicate.isString(content)) {
    return new TextEncoder().encode(content);
  }

  return content;
};

/**
 * The SHA-256 digest of a text or a file's contents, in hexadecimal: a fixed-length name for state they identify.
 */
export const fingerprint = (content: Fingerprinted) => {
  return Digest.Digest.use((digest) => {
    return digest.digestHex(Digest.sha256, contentBytes(content));
  });
};

/**
 * The name of the entry in a folder of the session state that a text identifies (`keyedName`).
 */
const keyed = (folder: string, text: string) => {
  return Effect.map(fingerprint(text), (hex) => {
    return keyedName(folder, hex);
  });
};

/**
 * What the session state claims, names and sweeps, on the given services.
 */
const claimsOn = (services: Context.Context<StateServices>) => {
  return {
    claim: (gitDir: string, name: string) => {
      return Effect.provideContext(claim(gitDir, name), services);
    },
    isClaimed: (gitDir: string, name: string) => {
      return Effect.provideContext(isClaimed(gitDir, name), services);
    },
    keyed: (folder: string, text: string) => {
      return Effect.provideContext(keyed(folder, text), services);
    },
    once: (call: SessionCall, name: string) => {
      return Effect.provideContext(once(call, name), services);
    },
    sweep: (call: SessionCall) => {
      return Effect.provideContext(sweepSessions(call), services);
    },
  };
};

/**
 * The session state on the services the layer is built with.
 */
const make = Effect.gen(function* () {
  const services = yield* Effect.map(Effect.context<StateServices>(), Context.pick(Digest.Digest, FileSystem.FileSystem, Path.Path));

  return {
    ...claimsOn(services),
    checkout: (folder: string) => {
      return Effect.provideContext(findCheckout(folder), services);
    },
    fingerprint: (content: Fingerprinted) => {
      return Effect.provideContext(fingerprint(content), services);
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
 * outside a repository in `$TMPDIR/harness-kit-<uid>/<hash of the folder>/<session>/`. The session id is made safe with
 * `stateName`; folders are owner-only; every write is atomic; and an entry that is a symbolic link or owned by another
 * user is refused with `StateEntryRefused`, never read or written through. An entry made at most once is claimed
 * (`once` for the session, `claim` and `isClaimed` for what every session of a checkout shares, in the kit's folder of
 * its git dir), which the operating system settles between calls at once. It also finds the working copy a folder lies
 * in (`checkout`), fingerprints the texts and files state is compared by (`fingerprint`) and names the entry a text
 * identifies (`keyed`). Nothing ends a session's state but `sweep`, which removes the state of the other sessions
 * beside the call's that nothing wrote for two weeks and answers how many it removed; the hook runs it at every session
 * start.
 */
export class SessionState extends Context.Service<SessionState>()('@microeinhundert/harness-kit/features/session/api/session-state/SessionState', {
  make,
}) {
  /**
   * The session state on the file system, paths and digest the layer is given.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
