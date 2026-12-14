import { Array, Effect, FileSystem, Function, Option, Path, pipe, Record, Result, Schema, String, Tuple } from 'effect';

import { GitReads } from '#src/features/git/api/git-reads.ts';
import type { Checkout } from '#src/features/session/api/git-checkout.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import type { SessionCall } from '#src/features/session/api/state-entry.ts';
import { stateName } from '#src/features/session/model/state-name.ts';
import { operationInProgress } from '#src/features/work-saved/api/branch-status.ts';
import { skipMarkers } from '#src/features/work-saved/model/work-saved.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * What a `Bash` call found: when the mark was taken, and each file git listed as changed or untracked, by absolute
 * path, with its modification time in milliseconds.
 */
const ShellMarkSchema = Schema.Struct({
  files: Schema.Record(Schema.String, Schema.Finite),
  time: Schema.Finite,
});

/**
 * The mark of a working copy before a `Bash` call.
 */
type ShellMark = typeof ShellMarkSchema.Type;

/**
 * Reads a mark from its text; none for text that is no mark.
 */
const decodeMark = Schema.decodeUnknownOption(Schema.fromJsonString(ShellMarkSchema));

/**
 * Writes a mark as text.
 */
const encodeMark = Schema.encodeEffect(Schema.fromJsonString(ShellMarkSchema));

/**
 * The modification times of files in milliseconds, by absolute path.
 */
type ModificationTimes = { readonly [File in string]: number };

/**
 * A working copy with the files git lists as changed or untracked in it.
 */
interface Survey {
  readonly checkout: Checkout;
  readonly files: ModificationTimes;
}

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
  const shared = `shell-marks/${stateName(policy)}`;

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
 * The files git lists as changed or untracked in a working copy, by absolute path: `git status` leaves out the files
 * git ignores, and lists each file of an untracked folder.
 */
const changedFiles = Effect.fnUntraced(function* (checkout: Checkout) {
  const path = yield* Path.Path;
  const gitReads = yield* GitReads;

  const output = yield* gitReads
    .read(
      {
        folder: checkout.root,
        gitDir: Option.none(),
        workTree: Option.none(),
      },
      ['-c', 'status.renames=false', 'status', '--porcelain', '-z', '--untracked-files=all'],
    )
    .pipe(Effect.orElseSucceed(Option.none<string>));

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
    concurrency: 'unbounded',
  });

  return Option.some<Survey>({
    checkout: checkout.value,
    files: Record.fromEntries(Array.getSomes(times)),
  });
});

/**
 * Stores the mark of the folder's working copy before a `Bash` call in the session's state; nothing outside a working
 * copy.
 */
export const takeMark = Effect.fnUntraced(function* (call: SessionCall, place: MarkPlace) {
  const sessionState = yield* SessionState;
  const survey = yield* surveyed(place.folder);

  if (Option.isNone(survey)) {
    return;
  }

  const text = yield* encodeMark({
    files: survey.value.files,
    time: place.time,
  });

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
 * The files a `Bash` call added or touched once it ended, by absolute path: those changed or untracked now that the
 * mark of the call ({@link markName}) did not list, or whose modification time is later than the mark's. The mark is
 * used once. None while a merge, a
 * rebase or a cherry-pick is in progress, and where no mark was taken.
 */
export const writtenSince = Effect.fnUntraced(function* (call: SessionCall, { folder, policy, toolUse }: Omit<MarkPlace, 'time'>) {
  const sessionState = yield* SessionState;
  const name = markName(policy, toolUse);
  const mark = yield* Effect.map(sessionState.read(call, name), Option.flatMap(decodeMark));

  yield* sessionState.remove(call, name);

  const survey = yield* surveyed(folder);

  if (Option.isNone(mark) || Option.isNone(survey)) {
    return Array.empty<string>();
  }

  if (yield* operationInProgress(survey.value.checkout.gitDir, stoppingOperations())) {
    return Array.empty<string>();
  }

  return writtenAfter(mark.value, survey.value);
});
