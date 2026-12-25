import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, Predicate, String } from 'effect';
import { Digest } from 'effect/crypto';

import type { SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { findCheckout } from '#src/features/session/api/git-checkout.ts';
import { StateEntryRefused } from '#src/features/session/model/session-failures.ts';
import { stateName } from '#src/features/session/model/state-name.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';
import { commandSpan, isPrintableName, shellWord, shownName, UNNAMABLE } from '#src/shared/model/printed-text.ts';

/**
 * The parts of a hook call that place its session state: the session and the folder it runs in.
 */
export interface SessionCall {
  readonly cwd: string;
  readonly sessionId: typeof SessionIdSchema.Type;
}

/**
 * The services the session state runs on.
 */
export type StateServices = Digest.Digest | FileSystem.FileSystem | Path.Path;

/**
 * What a state entry must be.
 */
type EntryType = 'Directory' | 'File';

/**
 * A state entry and the folders above it, from the kit's folder down to the one that holds it, which the kit checks
 * (and creates, to write) in that order.
 */
export interface EntryPlace {
  readonly entry: string;
  readonly folders: readonly string[];
  /**
   * The session's own folder.
   */
  readonly session: string;
}

/**
 * The folder the kit keeps its state in, inside a git dir or the temporary folder.
 */
export const STATE_FOLDER = 'harness-kit';

/**
 * How many hexadecimal digits of the SHA-256 digest of the session's folder name its state in the temporary folder.
 */
const ROOT_HASH_LENGTH = 16;

/**
 * The user the kit runs as, who must own every state entry; none where the platform has no user ids.
 */
const OWNER = Option.fromNullishOr(globalThis.process.getuid?.());

/**
 * The kit's folder in the temporary folder, which every user shares: one per user (`harness-kit-<uid>`), so a folder
 * another user created, by accident or on purpose under another name, never stands in the way.
 */
const TEMPORARY_STATE_FOLDER = Option.match(OWNER, {
  onNone: Function.constant(STATE_FOLDER),
  onSome: (owner) => {
    return `${STATE_FOLDER}-${owner}`;
  },
});

/**
 * The mode every state folder is kept at: its owner's alone.
 */
export const FOLDER_MODE = 0o700;

/**
 * The permission bits of a mode below this are those of the group and of others, which no state folder may have.
 */
const OWNER_BITS = 0o100;

/**
 * The folder a session works in: `CLAUDE_PROJECT_DIR`, which Claude Code sets for hooks, else the call's folder.
 */
const sessionFolder = (call: SessionCall) => {
  return Effect.map(
    sessionVariable('CLAUDE_PROJECT_DIR'),
    Option.getOrElse(() => {
      return call.cwd;
    }),
  );
};

/**
 * The temporary folder where no `TMPDIR` names one.
 */
const DEFAULT_TEMPORARY_FOLDER = '/tmp';

/**
 * The temporary folder: `TMPDIR`, else `/tmp`.
 */
const temporaryFolder = Effect.map(sessionVariable('TMPDIR'), Option.getOrElse(Function.constant(DEFAULT_TEMPORARY_FOLDER)));

/**
 * The nearest folder above an entry whose path can be printed, as one word of a command; the root where none can.
 */
const printableFolder = (entry: string) => {
  return pipe(entry, String.split('/'), Array.takeWhile(isPrintableName), Array.join('/'), Option.liftPredicate(String.isNonEmpty), Option.flatMap(shellWord), Option.getOrElse(Function.constant('/')));
};

/**
 * How to remove an entry: the command, or, where that cannot name the entry, the folder it lies below and the command
 * that shows every character of the names in there. An escape in the first command would name another folder.
 */
const removal = (entry: string) => {
  return Option.match(shellWord(entry), {
    onNone: () => {
      const folder = printableFolder(entry);

      return `Its path ${UNNAMABLE}: remove it by hand below ${folder}, where ${commandSpan(`ls -b ${folder}`)} shows how each name is written,`;
    },
    onSome: (word) => {
      return `Remove it (rm -r -- ${word})`;
    },
  });
};

/**
 * The refusal of a state entry, with the problem it has and the step that clears it.
 */
const refused = (entry: string, problem: string) => {
  return StateEntryRefused.make({
    message: `harness-kit will not use the session state entry ${shownName(entry)}: it is ${problem}. ${removal(entry)} and retry; harness-kit writes a new one.`,
    path: entry,
  });
};

/**
 * The problem an entry that should be of the given type has; none when the kit may use it.
 */
const entryProblem = (info: FileSystem.File.Info, type: EntryType) => {
  const checks = [
    {
      failed: info.type === 'SymbolicLink',
      problem: 'a symbolic link',
    },
    {
      failed: Option.exists(OWNER, (owner) => {
        return !Option.contains(info.uid, owner);
      }),
      problem: 'owned by another user',
    },
    {
      failed: info.type !== type,
      problem: `not a ${String.toLowerCase(type)}`,
    },
  ];

  return Option.map(
    Array.findFirst(checks, (check) => {
      return check.failed;
    }),
    (check) => {
      return check.problem;
    },
  );
};

/**
 * Fails with `StateEntryRefused` when the entry, as the given information describes it, is a symbolic link, is owned by
 * another user or is not of the given type.
 */
export const requireUsable = (entry: string, info: FileSystem.File.Info, type: EntryType) => {
  return Option.match(entryProblem(info, type), {
    onNone: Function.constant(Effect.void),
    onSome: (problem) => {
      return Effect.fail(refused(entry, problem));
    },
  });
};

/**
 * Whether a folder the kit owns lets its group or others in.
 */
const isOpenFolder = (info: FileSystem.File.Info, type: EntryType) => {
  if (type !== 'Directory' || Option.isNone(OWNER)) {
    return false;
  }

  return info.mode % OWNER_BITS !== 0;
};

/**
 * Whether the entry exists and the kit may use it; fails with `StateEntryRefused` when it is a symbolic link, is owned
 * by another user or is not of the given type. A folder of the kit's that lets its group or others in is narrowed back
 * to its owner (mode 700) before it is used.
 */
export const trusted = Effect.fnUntraced(function* (entry: string, type: EntryType) {
  const fileSystem = yield* FileSystem.FileSystem;

  const found = yield* absentWhenMissing(fileSystem.lstat(entry));

  if (Option.isNone(found)) {
    return false;
  }

  yield* requireUsable(entry, found.value, type);

  if (isOpenFolder(found.value, type)) {
    yield* fileSystem.chmod(entry, FOLDER_MODE);
  }

  return true;
});

/**
 * Creates one folder of the kit's state if it is missing, owner-only, and checks it ({@link trusted}).
 */
export const makeFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.makeDirectory(folder, {
    mode: FOLDER_MODE,
    recursive: true,
  });

  return yield* trusted(folder, 'Directory');
});

/**
 * Creates every folder of an entry that is missing, from the kit's folder down, each checked before the next.
 */
export const makeFolders = (place: EntryPlace) => {
  return Effect.forEach(place.folders, makeFolder, {
    concurrency: 1,
    discard: true,
  });
};

/**
 * Whether every folder of an entry exists and the kit may use it.
 */
export const foldersTrusted = (place: EntryPlace) => {
  return Effect.forEach(
    place.folders,
    (folder) => {
      return trusted(folder, 'Directory');
    },
    {
      concurrency: 1,
    },
  ).pipe(Effect.map(Array.every(Predicate.isTruthy)));
};

/**
 * The kit's folder in the temporary folder, `harness-kit-<uid>` in `TMPDIR` (else `/tmp`), which holds the state of
 * every session outside a repository and the gate runs (`gates/`).
 */
export const temporaryStateRoot = Effect.gen(function* () {
  const path = yield* Path.Path;
  const temporary = yield* temporaryFolder;

  return path.join(temporary, TEMPORARY_STATE_FOLDER);
});

/**
 * The kit's folder in the temporary folder and the folders below it down to the session's own, under a hash of the
 * session's folder.
 */
const temporaryFolders = Effect.fnUntraced(function* (folder: string, session: string) {
  const path = yield* Path.Path;
  const digest = yield* Digest.Digest;
  const hex = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(folder));
  const hash = pipe(hex, String.slice(0, ROOT_HASH_LENGTH));
  const base = yield* temporaryStateRoot;

  return Array.make(base, path.join(base, hash), path.join(base, hash, session));
});

/**
 * The kit's folder and the folders below it down to the session's own: in the git dir of the session's working copy,
 * else in the temporary folder under a hash of the session's folder.
 */
const sessionFolders = Effect.fnUntraced(function* (call: SessionCall) {
  const path = yield* Path.Path;
  const folder = yield* Effect.map(sessionFolder(call), path.resolve);
  const checkout = yield* findCheckout(folder);
  const session = stateName(call.sessionId);

  if (Option.isNone(checkout)) {
    return yield* temporaryFolders(folder, session);
  }

  const base = path.join(checkout.value.gitDir, STATE_FOLDER);

  return Array.make(base, path.join(base, session));
});

/**
 * Where an entry that every session of a checkout shares lives, by the checkout's git dir and the entry's name relative
 * to the kit's folder in it (`session-start-checked/<Policy>`): the kit's folder and the one that holds the entry are
 * its folders.
 */
export const sharedPlace = (path: Path.Path, gitDir: string, name: string): EntryPlace => {
  const base = path.join(gitDir, STATE_FOLDER);
  const entry = path.join(base, name);

  return {
    entry,
    folders: Array.dedupe([base, path.dirname(entry)]),
    session: base,
  };
};

/**
 * Where a state entry of the call's session lives, by its name relative to the session's folder (`touches/<file>`).
 */
export const placeOf = Effect.fnUntraced(function* (call: SessionCall, name: string) {
  const path = yield* Path.Path;
  const folders = yield* sessionFolders(call);
  const session = Array.lastNonEmpty(folders);
  const entry = path.join(session, name);
  const parent = path.dirname(entry);

  const place: EntryPlace = {
    entry,
    folders: Array.dedupe([...folders, ...Array.filter([parent], String.startsWith(session))]),
    session,
  };

  return place;
});
