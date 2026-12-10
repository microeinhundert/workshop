import { Array, Effect, FileSystem, Option, pipe, Struct } from 'effect';

import type { ShellWrites } from '#src/features/protection/model/shell-writes.ts';
import type { Unresolved } from '#src/features/protection/model/write-resolution.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * Why a folder that feeds an interpreter reading its code from its input is asked about: a command that names it as an
 * operand (`grep x folder`, `cat folder`) reads or lists the files in it, which the line does not name.
 */
const DIRECTORY_INPUT = 'a folder that feeds an interpreter reading its code from its input, whose files the line does not name, so harness-kit cannot read what the interpreter would run';

/**
 * Whether a path is a folder.
 */
const isDirectory = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* absentWhenUnreadable(fileSystem.stat(file));

  return Option.exists(info, ({ type }) => {
    return type === 'Directory';
  });
});

/**
 * What a command's writes are with the folders that feed its interpreters added as constructs the guards ask about: a
 * file operand of a stage before an interpreter that reads its code from its input (`InterpreterRun.input`) that is a
 * folder.
 */
export const withDirectoryInputs = Effect.fnUntraced(function* (found: ShellWrites) {
  const files = pipe(
    found.interpreters,
    Array.filter(Struct.get('stdin')),
    Array.flatMap(({ input }) => {
      return input.files;
    }),
    Array.dedupe,
  );

  const folders = yield* Effect.filter(files, isDirectory, {
    concurrency: 1,
  });

  const unresolved = Array.map(folders, (file): Unresolved => {
    return {
      text: file,
      why: DIRECTORY_INPUT,
    };
  });

  return {
    ...found,
    unresolved: [...found.unresolved, ...unresolved],
  };
});
