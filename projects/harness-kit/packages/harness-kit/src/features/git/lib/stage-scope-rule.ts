import type { Location } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, Result, String } from 'effect';

import { bashRule, refusal } from '#src/features/git/lib/bash-guard.ts';
import { folderLocation } from '#src/features/git/lib/command-start.ts';
import { readLines, toplevel } from '#src/features/git/lib/git-facts.ts';
import type { BashCall } from '#src/features/git/model/bash-call.ts';
import { type BroadAdd, broadAdd, commitsAll, dryRunPaths, STAGE_FIX, stageReason, type StageScopeOptions } from '#src/features/git/model/stage-scope.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Decision } from '#src/features/hook/model/decision.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { sessionWrites } from '#src/features/session/lib/written-files.ts';
import { absentWhenMissing } from '#src/shared/lib/absent-when-unreadable.ts';
import { type GitCommand, gitCommands, type GitLocation } from '#src/shared/model/git-commands.ts';

/**
 * The folder of the session state that holds a marker for each set of foreign files the guard refused once.
 */
const REFUSED = 'stage-scope';

/**
 * Git's global options that keep it from quoting the paths it prints.
 */
const PLAIN_PATHS = ['-c', 'core.quotepath=off'];

/**
 * A file's path with its folder's symbolic links resolved, so that the path git reports and the path a tool was given
 * name one file alike; the path as it is when its folder does not exist.
 */
const canonical = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.dirname(file);

  const resolved = yield* fileSystem.realPath(folder).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(folder);
    }),
  );

  return path.join(resolved, path.basename(file));
});

/**
 * Whether a path is an existing regular file, which a pathspec names and nothing else (no folder, pattern or magic).
 */
const isFile = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const info = yield* absentWhenMissing(fileSystem.stat(file));

  return Option.exists(info, (found) => {
    return found.type === 'File';
  });
});

/**
 * The paths a `git add` would stage, as git names them (relative to the working copy's toplevel): those its dry run
 * lists, none when it names only files that exist, which is a narrow stage the guard leaves alone.
 */
const addNames = Effect.fnUntraced(function* (stage: BroadAdd, location: GitLocation) {
  const path = yield* Path.Path;

  const named = yield* Effect.forEach(
    stage.pathspecs,
    (spec) => {
      return isFile(path.resolve(location.folder, spec));
    },
    {
      concurrency: 1,
    },
  );

  if (!stage.sweeps && Array.every(named, Function.identity)) {
    return [];
  }

  const lines = yield* readLines(location, [...PLAIN_PATHS, 'add', '--dry-run', ...stage.args]);

  return dryRunPaths(Option.getOrElse(lines, Array.empty<string>));
});

/**
 * The paths a `git commit -a` would stage first: the tracked files that changed, relative to the toplevel.
 */
const trackedChanges = Effect.fnUntraced(function* (location: GitLocation) {
  const names = yield* readLines(location, [...PLAIN_PATHS, 'diff', '--name-only']);

  return Option.getOrElse(names, Array.empty<string>);
});

/**
 * The paths a command would stage beyond its own words: a broad `git add`'s, or a `git commit -a`'s; none for any
 * other.
 */
const stagedNames = Effect.fnUntraced(function* (command: GitCommand, location: GitLocation) {
  const add = broadAdd(command);

  if (Option.isSome(add)) {
    return yield* addNames(add.value, location);
  }

  if (commitsAll(command)) {
    return yield* trackedChanges(location);
  }

  return [];
});

/**
 * The files a command would stage, absolute.
 */
const stagedFiles = Effect.fnUntraced(function* (command: GitCommand, location: GitLocation) {
  const path = yield* Path.Path;
  const names = yield* stagedNames(command, location);

  if (!Array.isReadonlyArrayNonEmpty(names)) {
    return [];
  }

  const top = yield* toplevel(location);

  if (Option.isNone(top)) {
    return [];
  }

  return Array.map(names, (name) => {
    return path.resolve(top.value, name);
  });
});

/**
 * The files a command would stage that the session never wrote, canonical and sorted.
 */
const foreignFiles = Effect.fnUntraced(function* (written: readonly string[], command: GitCommand, start: string) {
  const location = Option.getOrElse(command.location, () => {
    return folderLocation(start);
  });

  const staged = yield* stagedFiles(command, location);

  const own = yield* Effect.forEach(written, canonical, {
    concurrency: 'unbounded',
  });

  const candidates = yield* Effect.forEach(staged, canonical, {
    concurrency: 'unbounded',
  });

  return pipe(candidates, Array.difference(own), Array.dedupe, Array.sort(String.Order));
});

/**
 * The foreign files of the first command of a line that would stage some.
 */
const firstForeign = (call: BashCall, start: Location, written: readonly string[]) => {
  return Effect.findFirstFilter(gitCommands(call.command, start), (command) => {
    return Effect.map(foreignFiles(written, command, start.cwd), (foreign) => {
      return Result.fromOption(Option.liftPredicate(foreign, Array.isReadonlyArrayNonEmpty), Function.constVoid);
    });
  });
};

/**
 * Whether the guard refused this set of files before, which it records now if it did not: it refuses a set once, also
 * of two calls at once (`SessionState.once`). The claim is the last thing the rule does before it answers, and it
 * stays ahead of the refusal because the claim is what tells the two calls apart; a claim that fails fails the rule,
 * which fails open as for a stage it cannot read, with nothing recorded, so the next stage of the set is judged anew.
 * What is left is a hook that dies between the claim and its answer: Claude Code blocks that call, and the retry is
 * not refused again.
 */
const refusedBefore = Effect.fnUntraced(function* (input: HookInput, foreign: readonly string[]) {
  const sessionState = yield* SessionState;
  const marker = yield* sessionState.keyed(REFUSED, Array.join(foreign, '\n'));
  const isFirst = yield* sessionState.once(input, marker);

  return !isFirst;
});

/**
 * The Decision of `stage-scope` for a Bash call: the first broad stage of the line that would sweep in files the
 * session never wrote, refused once for each set of them. A session whose record of written files never began is not
 * judged.
 */
const stageDecision = (options: StageScopeOptions) => {
  return Effect.fnUntraced(function* (call: BashCall, start: Location, input: HookInput) {
    const written = yield* sessionWrites(input);

    if (Option.isNone(written)) {
      return Option.none<Decision>();
    }

    const foreign = yield* firstForeign(call, start, written.value);

    if (Option.isNone(foreign)) {
      return Option.none<Decision>();
    }

    const repeated = yield* refusedBefore(input, foreign.value);

    if (repeated) {
      return Option.none<Decision>();
    }

    return refusal(stageReason(foreign.value, options.limit), STAGE_FIX);
  });
};

/**
 * The rule of `stage-scope` for the given options, on the git reads and the session state of its context.
 */
export const stageScopeRule = (options: StageScopeOptions) => {
  return bashRule(stageDecision(options));
};
