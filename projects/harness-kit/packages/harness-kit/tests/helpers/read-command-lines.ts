import { assert } from '@effect/vitest';
import { Array, ConfigProvider, Effect, Function, Option, pipe } from 'effect';

import { readCommandLine } from '#src/features/command-line/lib/read-command-line.ts';
import type { CommandLineReading, CommandWord, LineCommand } from '#src/features/command-line/model/command-line-reading.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';

/**
 * What stands for a folder, a program or a file the reading does not know.
 */
export const UNKNOWN = '?';

/**
 * The reading of a hook call with the given home folder.
 */
export const readingAt = (input: HookInput, home = '/home/agent') => {
  return readCommandLine(input).pipe(
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({
        HOME: home,
      }),
    ),
  );
};

/**
 * The reading of a Bash call about to run.
 */
export const readingOf = (line: string) => {
  return readingAt(preToolUse(line));
};

/**
 * A word as a test reads it: its value, or what the line wrote for it in angle brackets where the value is not known.
 */
const wordLine = ({ text, value }: CommandWord) => {
  return Option.getOrElse(value, () => {
    return `<${text}>`;
  });
};

/**
 * A command as a test reads it: its folder, the programs it stands behind, outermost
 * first, its program and its arguments (`/work/repository$ [sudo] git push`).
 */
const commandLine = ({ args, folder, program, wrappers }: LineCommand) => {
  const place = `${Option.getOrElse(folder, Function.constant(UNKNOWN))}$`;
  const behind = Array.isReadonlyArrayEmpty(wrappers) ? [] : [`[${Array.join(wrappers, ' ')}]`];

  return pipe([place, ...behind, Option.getOrElse(program, Function.constant(UNKNOWN)), ...Array.map(args, wordLine)], Array.join(' '));
};

/**
 * Checks what the reading of a hook call holds.
 */
export const expectReading = (input: HookInput, expected: CommandLineReading) => {
  return Effect.map(readingAt(input), (reading) => {
    assert.deepStrictEqual(reading, expected);
  });
};

/**
 * Checks the commands of a Bash call about to run, each as one text.
 */
export const expectCommands = (line: string, expected: readonly string[]) => {
  return Effect.map(readingOf(line), ({ commands }) => {
    assert.deepStrictEqual(Array.map(commands, commandLine), expected);
  });
};

/**
 * Checks the files the redirections of a Bash call about to run write.
 */
export const expectWrites = (line: string, expected: readonly string[]) => {
  return Effect.map(readingOf(line), ({ writes }) => {
    assert.deepStrictEqual(Array.map(writes, Option.getOrElse(Function.constant(UNKNOWN))), expected);
  });
};
