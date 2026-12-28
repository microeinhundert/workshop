import { absentWhenUnreadable } from '@microeinhundert/effect-kit';
import { Array, ByteSize, Duration, Effect, FileSystem, Function, Option, Path, pipe, Record, Result, Schema, String, Tuple } from 'effect';

import { GitReads } from '#src/features/git/api/git-reads.ts';
import { type Checkout, counterpartIn } from '#src/features/session/api/git-checkout.ts';
import { MAX_ENTRY_SIZE, SessionState } from '#src/features/session/api/session-state.ts';
import type { SessionCall } from '#src/features/session/api/state-entry.ts';
import { operationInProgress } from '#src/features/work-saved/api/branch-status.ts';
import { skipMarkers } from '#src/features/work-saved/model/work-saved-options.ts';

/**
 * What a `Bash` call found: the root of the checkout it works in, which the survey after the call reads again wherever
 * the command left the shell, the folder the command started in, when the mark was taken, each file git listed as
 * changed or untracked, by absolute path, with its modification time in milliseconds, and whose mark it is, the
 * Policy's id, the folder it works in and the call's id (absent from a Claude Code that sends none), by which a later
 * call finds the entry of a mark that was never used ({@link dropUnusedMarks}).
 */
const ShellMarkSchema = Schema.Struct({
  checkout: Schema.String,
  cwd: Schema.String,
  files: Schema.Record(Schema.String, Schema.Finite),
  folder: Schema.String,
  policy: Schema.String,
  time: Schema.Finite,
  toolUse: Schema.OptionFromOptionalKey(Schema.String),
});

/**
 * The mark of a working copy before a `Bash` call.
 */
type ShellMark = typeof ShellMarkSchema.Type;

/**
 * Reads a mark from its text; none for text that is no mark.
 */
const decodeMark = Schema.decodeOption(Schema.fromJsonString(ShellMarkSchema));

/**
 * Writes a mark as text.
 */
const encodeMark = Schema.encodeEffect(Schema.fromJsonString(ShellMarkSchema));

/**
 * The modification times of files in milliseconds, by absolute path.
 */
type ModificationTimes = typeof ShellMarkSchema.fields.files.Type;

/**
 * The folder of the session state that holds the marks.
 */
const MARKS = 'shell-marks';

/**
 * How long after a mark was taken a later call of its Policy drops it as never used: far longer than a `Bash` call
 * runs, so the mark of a call that still runs stays.
 */
const UNUSED_AGE = Duration.hours(1);

/**
 * Whose mark it is: the Policy's id, the folder it works in and the tool call's id.
 */
interface MarkOwner {
  /**
   * The folder the Policy works in (`PolicyRoot`): an entry limited to folders runs once in each that a call touches.
   */
  readonly folder: string;
  readonly policy: string;
  /**
   * The id Claude Code gives the tool call, the same before and after it; none from a Claude Code that sends none.
   */
  readonly toolUse: Option.Option<string>;
}

/**
 * A mark to take: whose it is, the checkout the call works in, the folder it starts in and the time.
 */
interface MarkPlace extends MarkOwner {
  readonly checkout: Checkout;
  readonly cwd: string;
  readonly time: number;
}

/**
 * The state entry of a mark, one for each owner: a Policy that works in two folders for one call keeps a mark for each,
 * and calls of one session that overlap (parallel tool calls, a subagent beside the main agent) each keep their own.
 * Calls without an id share the entry of their Policy and folder.
 */
const markName = Effect.fnUntraced(function* ({ folder, policy, toolUse }: MarkOwner) {
  const sessionState = yield* SessionState;
  const id = Option.getOrElse(toolUse, Function.constant(''));

  return yield* sessionState.keyed(MARKS, `${policy}\n${id}\n${folder}`);
});

/**
 * The git dir entries that show a merge, a rebase or a cherry-pick in progress.
 */
const stoppingOperations = () => {
  return skipMarkers(['merge', 'rebase', 'cherry-pick']);
};

/**
 * The path of a `git status --porcelain -z` entry (`XY <path>`).
 */
const statusPath = String.slice(3);

/**
 * The output of `git status` in a working copy, where git gives one; none where it answers otherwise or gives no
 * answer, which is logged at the debug level (`shell_git_status_failed`, with the problem).
 */
const statusOutput = Effect.fnUntraced(function* (checkout: Checkout) {
  const gitReads = yield* GitReads;

  return yield* gitReads
    .read(
      {
        folder: checkout.root,
        gitDir: Option.none(),
        workTree: Option.none(),
      },
      ['-c', 'status.renames=false', 'status', '--porcelain', '-z', '--untracked-files=all'],
    )
    .pipe(
      Effect.tapError((error) => {
        return Effect.logDebug('shell_git_status_failed').pipe(
          Effect.annotateLogs({
            problem: error.message,
          }),
        );
      }),
      Effect.orElseSucceed(Option.none<string>),
    );
});

/**
 * The files git lists as changed or untracked in a working copy, by absolute path: `git status` leaves out the files
 * git ignores, and lists each file of an untracked folder.
 */
const changedFiles = Effect.fnUntraced(function* (checkout: Checkout) {
  const path = yield* Path.Path;
  const output = yield* statusOutput(checkout);

  return pipe(
    output,
    Option.map(String.split('\0')),
    Option.getOrElse(Array.empty<string>),
    Array.filterMap((entry) => {
      if (String.isEmpty(entry)) {
        return Result.failVoid;
      }

      return Result.succeed(path.join(checkout.root, statusPath(entry)));
    }),
  );
});

/**
 * The modification time of a file in milliseconds, with its path; none for a file that is gone.
 */
const modifiedAt = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* absentWhenUnreadable(fileSystem.stat(file));

  return Option.flatMap(info, (found) => {
    return Option.map(found.mtime, (mtime) => {
      return Tuple.make(file, mtime.getTime());
    });
  });
});

/**
 * How many changed files are looked at at once for their modification time: a working copy that a build or a checkout
 * changed lists thousands, and a `stat` of each at the same moment would hold that many descriptors' worth of work in
 * the thread pool and could pass the limit of open files a process has (256 by default on macOS).
 */
const MODIFIED_AT_CONCURRENCY = 16;

/**
 * The files git lists as changed or untracked in a working copy, with their modification times.
 */
const surveyed = Effect.fnUntraced(function* (checkout: Checkout) {
  const files = yield* changedFiles(checkout);

  const times = yield* Effect.forEach(files, modifiedAt, {
    concurrency: MODIFIED_AT_CONCURRENCY,
  });

  const survey: ModificationTimes = Record.fromEntries(Array.getSomes(times));

  return survey;
});

/**
 * Removes a mark from the session's state.
 */
const dropMark = Effect.fnUntraced(function* (call: SessionCall, owner: MarkOwner) {
  const sessionState = yield* SessionState;
  const name = yield* markName(owner);

  yield* sessionState.remove(call, name);
});

/**
 * Removes the marks of the Policy that were taken longer than {@link UNUSED_AGE} before the given time: those of calls
 * that never ended, such as one the user declined, whose `PostToolUse` never came to use the mark.
 */
const dropUnusedMarks = Effect.fnUntraced(function* (call: SessionCall, { policy, time }: MarkPlace) {
  const sessionState = yield* SessionState;
  const texts = yield* sessionState.list(call, MARKS);

  const unused = pipe(
    texts,
    Array.map((text) => {
      return decodeMark(text);
    }),
    Array.getSomes,
    Array.filter((mark) => {
      return mark.policy === policy && time - mark.time > Duration.toMillis(UNUSED_AGE);
    }),
  );

  yield* Effect.forEach(
    unused,
    (mark) => {
      return dropMark(call, mark);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Whether a mark's text is above the size a state entry is read to, logged at the debug level (`shell_mark_too_large`,
 * with the size) where it is: a longer mark would be read cut off and never decode, and the sweep of unused marks
 * (`dropUnusedMarks`) decodes each to read its age.
 */
const tooLarge = Effect.fnUntraced(function* (text: string) {
  const size = ByteSize.bytes(new TextEncoder().encode(text).length);

  if (!ByteSize.isGreaterThan(size, MAX_ENTRY_SIZE)) {
    return false;
  }

  yield* Effect.logDebug('shell_mark_too_large').pipe(
    Effect.annotateLogs({
      size: ByteSize.format(size),
    }),
  );

  return true;
});

/**
 * Stores the mark of the checkout a `Bash` call works in, taken before the call, in the session's state, after dropping
 * the Policy's marks that were never used ({@link dropUnusedMarks}).
 */
export const takeMark = Effect.fnUntraced(function* (call: SessionCall, place: MarkPlace) {
  const sessionState = yield* SessionState;
  const files = yield* surveyed(place.checkout);

  yield* dropUnusedMarks(call, place);

  const text = yield* encodeMark({
    checkout: place.checkout.root,
    cwd: place.cwd,
    files,
    folder: place.folder,
    policy: place.policy,
    time: place.time,
    toolUse: place.toolUse,
  });

  // A working copy with that many changed files takes no mark, and a call's own writes go unformatted, as they do where
  // no mark can be read; a mark of the same name that an earlier call left goes too, so none is read in its place.
  if (yield* tooLarge(text)) {
    yield* dropMark(call, place);

    return;
  }

  const name = yield* markName(place);

  yield* sessionState.write(call, name, text);
});

/**
 * The files a survey lists that the mark did not, or that are modified later than the mark has them (later than the
 * mark's time where it lacks them).
 */
const writtenAfter = (mark: ShellMark) => {
  return (survey: ModificationTimes) => {
    return Array.filterMap(Record.toEntries(survey), ([file, modified]) => {
      if (modified > (mark.files[file] ?? mark.time)) {
        return Result.succeed(file);
      }

      return Result.failVoid;
    });
  };
};

/**
 * The mark of a `Bash` call ({@link markName}), removed from the session's state as it is read, so it is used once;
 * none where no mark was taken.
 */
const usedMark = Effect.fnUntraced(function* (call: SessionCall, owner: MarkOwner) {
  const sessionState = yield* SessionState;
  const name = yield* markName(owner);
  const mark = yield* Effect.map(sessionState.read(call, name), Option.flatMap(decodeMark));

  yield* sessionState.remove(call, name);

  return mark;
});

/**
 * The checkout with the given root, as it is now; none once a call removed it, even where it lay inside another
 * checkout, whose files are none of the mark's.
 */
const checkoutWithRoot = Effect.fnUntraced(function* (root: string) {
  const sessionState = yield* SessionState;
  const found = yield* sessionState.checkout(root);

  return Option.filter(found, (checkout) => {
    return checkout.root === root;
  });
});

/**
 * The folder of a checkout that stands where the given folder does in its own: the folder itself where it lies in that
 * checkout, else, for a Policy that works in the session's checkout, its counterpart in the one the call ran in.
 */
const folderIn = Effect.fnUntraced(function* (checkout: Checkout, folder: string) {
  const sessionState = yield* SessionState;
  const own = yield* sessionState.checkout(folder);

  if (Option.isNone(own)) {
    return folder;
  }

  return yield* counterpartIn(checkout, own.value, folder);
});

/**
 * The files a `Bash` call wrote, by absolute path, the folder its command started in, where the payload after the call
 * gives the one it left the shell in, and the folder the Policy works in for the call: its own, or its counterpart in
 * another checkout of the repository the call ran in ({@link folderIn}).
 */
export interface ShellWritten {
  readonly cwd: string;
  readonly files: readonly string[];
  readonly folder: string;
}

/**
 * Whether what a `Bash` call wrote names any file.
 */
export const hasWrittenFiles = ({ files }: ShellWritten) => {
  return Array.isReadonlyArrayNonEmpty(files);
};

/**
 * The files a `Bash` call added or touched once it ended, in the checkout its mark ({@link markName}) was taken of,
 * with the counterpart there of the folder the Policy works in: those changed or untracked now that the mark did not
 * list, or whose modification time is later than the mark's. The mark is used once. None where it wrote none, while a
 * merge, a rebase or a cherry-pick is in progress, and where no mark was taken, which leaves git unasked.
 */
export const writtenSince = Effect.fnUntraced(function* (call: SessionCall, owner: MarkOwner) {
  const mark = yield* usedMark(call, owner);

  if (Option.isNone(mark)) {
    return Option.none<ShellWritten>();
  }

  const checkout = yield* checkoutWithRoot(mark.value.checkout);

  if (Option.isNone(checkout) || (yield* operationInProgress(checkout.value.gitDir, stoppingOperations()))) {
    return Option.none<ShellWritten>();
  }

  const files = yield* Effect.map(surveyed(checkout.value), writtenAfter(mark.value));
  const counterpart = yield* folderIn(checkout.value, owner.folder);

  return Option.liftPredicate<ShellWritten>(
    {
      cwd: mark.value.cwd,
      files,
      folder: counterpart,
    },
    hasWrittenFiles,
  );
});
