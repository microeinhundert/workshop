// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Context, Effect, Function, MutableHashMap, Option, Struct } from 'effect';

import type { StartedLine } from '#src/features/command-line/lib/line-reader.ts';
import { type CommandLineReading, NO_COMMAND_LINE } from '#src/features/command-line/model/command-line-reading.ts';
import { bashCallOf } from '#src/features/git/model/bash-call.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';

/**
 * The reader of a command line, with the shell parser it reads it by, loaded on the
 * first Bash call a Policy asks about, so no other hook call loads the parser for it.
 */
const lineReader = loadChunk(() => {
  return import('#src/features/command-line/lib/line-reader.ts');
});

/**
 * What the process has read of the command lines it was asked about, by start and command: the bin answers one hook
 * call per process, so the Policies of one call share one reading of its line, and the time it may take.
 */
const LinesRead = Context.Reference<MutableHashMap.MutableHashMap<string, CommandLineReading>>('@microeinhundert/harness-kit/features/command-line/lib/read-command-line/LinesRead', {
  defaultValue: MutableHashMap.empty,
});

/**
 * Reads a command line, once for each start and command. The Policies of a call run side by side, so what was read is
 * looked up once the reader is there: a reading holds the event loop, and the next one that asks finds it done.
 */
const sharedReading = Effect.fnUntraced(function* (line: StartedLine) {
  const { readLine } = yield* lineReader;
  const linesRead = yield* LinesRead;
  const { command, cwd, home } = line;
  const key = Array.join([Option.getOrElse(cwd, Function.constant('')), Option.getOrElse(home, Function.constant('')), command], '\u0000');
  const known = MutableHashMap.get(linesRead, key);

  if (Option.isSome(known)) {
    return known.value;
  }

  const reading = yield* readLine(line);

  MutableHashMap.set(linesRead, key, reading);

  return reading;
});

/**
 * The folder the line of a Bash call starts in, where the call is about to run. The `cwd` of a call that ran is where
 * the shell stood after it, from which nothing tells where it started.
 */
const startFolder = (input: HookInput) => {
  return Option.map(Option.liftPredicate(input, HookInputSchema.guards.PreToolUse), Struct.get('cwd'));
};

/**
 * The commands the command line of a Bash call runs, each with its program, its arguments, the folder it runs in and
 * what it stands behind, and the files the line's redirections write, read with the shell parser of the kit's own
 * Policies. What the line does not tell is none, never a guess. Any other call gives no command and no file.
 *
 * It never fails: a line the kit cannot read whole says so (`isComplete`).
 */
export const readCommandLine = Effect.fn('readCommandLine')(function* (input: HookInput): Effect.fn.Return<CommandLineReading> {
  const call = bashCallOf(input);

  if (Option.isNone(call)) {
    return NO_COMMAND_LINE;
  }

  return yield* sharedReading({
    command: call.value.command,
    cwd: startFolder(input),
    home: yield* sessionVariable('HOME'),
  });
});
