import { Array, Function, Option, pipe, Result, String } from 'effect';
import { ChildProcess } from 'effect/process';

import type { Location } from '#src/features/invocation/model/invocation.ts';
import { possibleWalk } from '#src/features/invocation/model/invocations.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';

/**
 * What stands for a folder the walk cannot know.
 */
export const UNKNOWN = '?';

/**
 * Folders as a test compares them: each once, sorted, `?` for one the walk cannot know.
 */
const named = (folders: readonly Option.Option<string>[]) => {
  return pipe(folders, Array.map(Option.getOrElse(Function.constant(UNKNOWN))), Array.dedupe, Array.sort(String.Order));
};

/**
 * What a walk of a line started at the location, `TEST_LOCATION` unless given, finds through the shells it may leave.
 */
export const walked = (source: string, location: Location = TEST_LOCATION) => {
  return possibleWalk(parse(source).script, location);
};

/**
 * The folders a line may leave the shell in.
 */
export const endsOf = (source: string, location: Location = TEST_LOCATION) => {
  return named(walked(source, location).ends);
};

/**
 * The folders the `ls` commands of a line may run in.
 */
export const lsFolders = (source: string, location: Location = TEST_LOCATION) => {
  return pipe(
    walked(source, location).invocations,
    Array.filterMap(({ command }) => {
      if (!ChildProcess.isStandardCommand(command) || command.command !== 'ls') {
        return Result.failVoid;
      }

      return Result.succeed(Option.fromUndefinedOr(command.options.cwd));
    }),
    named,
  );
};
