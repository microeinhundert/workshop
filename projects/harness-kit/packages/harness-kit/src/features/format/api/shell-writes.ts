import { absentWhenUnreadable } from '@microeinhundert/effect-kit';
import { Array, ByteSize, Duration, Effect, FileSystem, Function, Option, Path, pipe, Record, Result, Schema, String, Tuple } from 'effect';

import { GitReads } from '#src/features/git/api/git-reads.ts';
import type { Checkout } from '#src/features/session/api/git-checkout.ts';
import { MAX_ENTRY_SIZE, SessionState } from '#src/features/session/api/session-state.ts';
import type { SessionCall } from '#src/features/session/api/state-entry.ts';
import { stateName } from '#src/features/session/model/state-name.ts';
import { operationInProgress } from '#src/features/work-saved/api/branch-status.ts';
import { skipMarkers } from '#src/features/work-saved/model/work-saved.ts';

/**
 * What a `Bash` call found: when the mark was taken, each file git listed as changed or untracked, by absolute path,
 * with its modification time in milliseconds, and whose mark it is, the Policy's id and the call's (absent from a
 * Claude Code that sends none), by which a later call finds the entry of a mark that was never used
 * ({@link dropUnusedMarks}). A mark of a kit that did not write whose it is names no Policy.
 */
const ShellMarkSchema = Schema.Struct({
  files: Schema.Record(Schema.String, Schema.Finite),
  policy: Schema.OptionFromOptionalKey(Schema.String),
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
 * A working copy with the files git lists as changed or untracked in it.
 */
interface Survey {
  readonly checkout: Checkout;
  readonly files: ModificationTimes;
}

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
 * Where a mark is taken: the Policy's id, the folder it works in and the time.
 */
interface MarkPlace {
  readonly folder: string;
  readonly policy: string;
  readonly time: number;
  /**
   * The id Claude Code gives the tool call, the same before and after it; none from a Claude Code that sends none.
   */
  readonly toolUse: Option.Option<string>;
}

/**
 * The state entry of a Policy's mark for a tool call: one per call where the call has an id, so calls of one session
 * that overlap (parallel tool calls, a subagent beside the main agent) each keep their own; one per Policy where it has
 * none, which such calls share. A state name holds no `.`, so the two forms never name the same entry.
 */
const markName = (policy: string, toolUse: Option.Option<string>) => {
  const shared = `${MARKS}/${stateName(policy)}`;

  return Option.match(toolUse, {
    onNone: Function.constant(shared),
    onSome: (id) => {
      return `${shared}.${stateName(id)}`;
    },
  });
};

/**
 * The git dir entries that show a merge, a rebase or a cherry-pick in progress.
 */
const stoppingOperations = () => {
  return skipMarkers({
    skipStates: ['merge', 'rebase', 'cherry-pick'],
  });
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
 * The working copy of the folder with its changed files and their modification times; none outside a working copy.
 */
const surveyed = Effect.fnUntraced(function* (folder: string) {
  const sessionState = yield* SessionState;
  const checkout = yield* sessionState.checkout(folder);

  if (Option.isNone(checkout)) {
    return Option.none<Survey>();
  }

  const files = yield* changedFiles(checkout.value);

  const times = yield* Effect.forEach(files, modifiedAt, {
    concurrency: MODIFIED_AT_CONCURRENCY,
  });

  return Option.some<Survey>({
    checkout: checkout.value,
    files: Record.fromEntries(Array.getSomes(times)),
  });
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
      return Option.contains(mark.policy, policy) && time - mark.time > Duration.toMillis(UNUSED_AGE);
    }),
  );

  yield* Effect.forEach(
    unused,
    (mark) => {
      return sessionState.remove(call, markName(policy, mark.toolUse));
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
 * Stores the mark of the folder's working copy before a `Bash` call in the session's state, after dropping the
 * Policy's marks that were never used ({@link dropUnusedMarks}); nothing outside a working copy.
 */
export const takeMark = Effect.fnUntraced(function* (call: SessionCall, place: MarkPlace) {
  const sessionState = yield* SessionState;
  const survey = yield* surveyed(place.folder);

  if (Option.isNone(survey)) {
    return;
  }

  yield* dropUnusedMarks(call, place);

  const text = yield* encodeMark({
    files: survey.value.files,
    policy: Option.some(place.policy),
    time: place.time,
    toolUse: place.toolUse,
  });

  // A working copy with that many changed files takes no mark, and a call's own writes go unformatted, as they do where
  // no mark can be read; a mark of the same name that an earlier call left goes too, so none is read in its place.
  if (yield* tooLarge(text)) {
    yield* sessionState.remove(call, markName(place.policy, place.toolUse));

    return;
  }

  yield* sessionState.write(call, markName(place.policy, place.toolUse), text);
});

/**
 * The files a survey lists that the mark did not, or that are modified later than the mark has them (later than the
 * mark's time where it lacks them).
 */
const writtenAfter = (mark: ShellMark, survey: Survey) => {
  return Array.filterMap(Record.toEntries(survey.files), ([file, modified]) => {
    if (modified > (mark.files[file] ?? mark.time)) {
      return Result.succeed(file);
    }

    return Result.failVoid;
  });
};

/**
 * The mark of a `Bash` call ({@link markName}), removed from the session's state as it is read, so it is used once;
 * none where no mark was taken.
 */
const usedMark = Effect.fnUntraced(function* (call: SessionCall, policy: string, toolUse: Option.Option<string>) {
  const sessionState = yield* SessionState;
  const name = markName(policy, toolUse);
  const mark = yield* Effect.map(sessionState.read(call, name), Option.flatMap(decodeMark));

  yield* sessionState.remove(call, name);

  return mark;
});

/**
 * The files a `Bash` call added or touched once it ended, by absolute path: those changed or untracked now that the
 * mark of the call ({@link markName}) did not list, or whose modification time is later than the mark's. The mark is
 * used once. None while a merge, a rebase or a cherry-pick is in progress, and where no mark was taken, which leaves
 * git unasked.
 */
export const writtenSince = Effect.fnUntraced(function* (call: SessionCall, { folder, policy, toolUse }: Omit<MarkPlace, 'time'>) {
  const mark = yield* usedMark(call, policy, toolUse);

  if (Option.isNone(mark)) {
    return Array.empty<string>();
  }

  const survey = yield* surveyed(folder);

  if (Option.isNone(survey)) {
    return Array.empty<string>();
  }

  if (yield* operationInProgress(survey.value.checkout.gitDir, stoppingOperations())) {
    return Array.empty<string>();
  }

  return writtenAfter(mark.value, survey.value);
});
