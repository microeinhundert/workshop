import { Array, ByteSize, Effect, FileSystem, Function, Option, Result } from 'effect';

import { projectFolder, type ToolCall } from '#src/features/protection/lib/tool-call-writes.ts';
import type { InterpreterRun } from '#src/features/protection/model/interpreter-runs.ts';
import { codeMention, type ProtectedArea, type ProtectedPlaces } from '#src/features/protection/model/protected-areas.ts';
import type { CopiedFile, ShellWrites } from '#src/features/protection/model/shell-writes.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * Code an interpreter run holds, where it is, and what holds its text as a refusal says it: the code itself, or the
 * file whose contents it is, so a refusal tells a file's text from the command line.
 */
interface RunCode {
  readonly code: string;
  readonly text: string;
  readonly where: string;
}

/**
 * What holds the text of a file a refusal speaks of: its contents, which the command line does not show.
 */
const textIn = (file: string) => {
  return `the text in ${file} (not the command line)`;
};

/**
 * Code an interpreter run holds with the interpreter that runs it.
 */
interface ProgramCode extends RunCode {
  readonly program: string;
}

/**
 * Code an interpreter runs that names a guarded area: the interpreter, where the code is and what holds its text (as a
 * refusal says them), the area and the place the code names.
 */
export interface InterpreterMention {
  readonly area: ProtectedArea;
  readonly mention: string;
  readonly program: string;
  readonly text: string;
  readonly where: string;
}

/**
 * The guarded areas a call is checked against, with where they lie.
 */
export interface GuardedPlaces {
  readonly guarded: readonly ProtectedArea[];
  readonly places: ProtectedPlaces;
}

/**
 * The files the command copies, moves or links into the given one, as the sources of the copies that may land on it, and
 * theirs in turn.
 */
const sourcesOf = (file: string, copies: readonly CopiedFile[], seen: readonly string[] = []): readonly string[] => {
  const sources = Array.filterMap(copies, ({ source, target }) => {
    if (target !== file || Array.contains(seen, source)) {
      return Result.failVoid;
    }

    return Result.succeed(source);
  });

  return Array.flatMap(sources, (source) => {
    return [source, ...sourcesOf(source, copies, [...seen, file, ...sources])];
  });
};

/**
 * The largest file read as code: a script is far smaller, and a larger file would hold up the hook.
 */
const MAX_CODE_SIZE = ByteSize.mebibytes(4);

/**
 * Whether a file is one the guard reads as code: a regular file no larger than `MAX_CODE_SIZE`. A device such as
 * `/dev/zero` or a FIFO is never read, since its read would never end.
 */
const readableAsCode = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* absentWhenUnreadable(fileSystem.stat(file));

  return Option.exists(info, ({ size, type }) => {
    return type === 'File' && ByteSize.isLessThanOrEqualTo(size, MAX_CODE_SIZE);
  });
});

/**
 * The code of a file, when it is a regular file that can be read, with where it is.
 */
const fileCode = Effect.fnUntraced(function* (file: string, where: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  if (!(yield* readableAsCode(file))) {
    return Option.none<RunCode>();
  }

  const code = yield* absentWhenUnreadable(fileSystem.readFileString(file));

  return Option.map(code, (text): RunCode => {
    return {
      code: text,
      text: textIn(file),
      where,
    };
  });
});

/**
 * The code of the given files that can be read, each with where it is.
 */
const filesCode = Effect.fnUntraced(function* (files: readonly string[], where: (file: string) => string) {
  const read = yield* Effect.forEach(
    Array.dedupe(files),
    (file) => {
      return fileCode(file, where(file));
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(read);
});

/**
 * The scripts an interpreter run may execute that can be read, and the files the same command copies, moves or links
 * into them.
 */
const scriptCode = Effect.fnUntraced(function* (run: InterpreterRun, found: ShellWrites) {
  const scripts = yield* filesCode(run.scripts, (file) => {
    return `the script ${file}`;
  });

  const sources = yield* filesCode(
    Array.flatMap(run.scripts, (script) => {
      return sourcesOf(script, found.copies);
    }),
    (file) => {
      return `${file}, which the command puts in place of the script it runs`;
    },
  );

  return [...scripts, ...sources];
});

/**
 * The whole command, when it writes a script the run may execute, or a file it reads its code from (the script is
 * unreadable or stale when the hook decides): a file of `run.scripts`, or, for a run that reads its code from its
 * input, a file of its `InterpreterRun.input`.
 */
const writtenScript = (run: InterpreterRun, command: string, found: ShellWrites): readonly RunCode[] => {
  const paths = Array.map(found.writes, ({ path }) => {
    return path;
  });

  const executed = run.stdin ? [...run.scripts, ...run.input.files] : run.scripts;

  const written = Array.filter(Array.dedupe(executed), (file) => {
    return Array.contains(paths, file);
  });

  return Array.map(written, (file): RunCode => {
    return {
      code: command,
      text: 'the command line itself',
      where: `the command that writes the script ${file}`,
    };
  });
};

/**
 * The text that reaches an interpreter that reads its code from its input (`InterpreterRun.input`), or the whole command
 * when the parser could not read it completely. The text is that of this interpreter alone where the line's shape tells
 * which text reaches which.
 */
const inputCode = (run: InterpreterRun, command: string, found: ShellWrites): readonly RunCode[] => {
  if (!run.stdin) {
    return [];
  }

  return [
    {
      code: Option.isSome(found.unparsed) ? command : run.input.text,
      text: 'that code',
      where: 'code it reads from its input',
    },
  ];
};

/**
 * The files that reach an interpreter reading its code from its input that can be read (`InterpreterRun.input`).
 */
const inputFilesCode = (run: InterpreterRun) => {
  if (!run.stdin) {
    return Effect.succeed(Array.empty<RunCode>());
  }

  return filesCode(run.input.files, (file) => {
    return `the file ${file}, which it reads as its input`;
  });
};

/**
 * The code an interpreter run holds: its inline code, the script it runs when that file can be read, the whole command
 * when it writes that script itself (the file is unreadable or stale when the hook decides), and, for one that reads
 * its code from its input, the text that reaches it as input (`InterpreterRun.input`; the whole command when the parser
 * could not read it completely).
 */
const interpreterCode = Effect.fnUntraced(function* (run: InterpreterRun, command: string, found: ShellWrites) {
  const scripts = yield* scriptCode(run, found);
  const inputFiles = yield* inputFilesCode(run);

  const inline = Option.map(run.inline, (code): RunCode => {
    return {
      code,
      text: 'that code',
      where: 'inline code',
    };
  });

  return [...Option.toArray(inline), ...scripts, ...writtenScript(run, command, found), ...inputCode(run, command, found), ...inputFiles];
});

/**
 * The code an interpreter run holds, each with the interpreter.
 */
const codeOf = (run: InterpreterRun, command: string, found: ShellWrites) => {
  return Effect.map(interpreterCode(run, command, found), (codes) => {
    return Array.map(codes, (held) => {
      return {
        ...held,
        program: run.program,
      };
    });
  });
};

/**
 * Code an interpreter runs that a guard's reading finds something in: what the guard found, the interpreter and where
 * the code is (as a refusal says it).
 */
export type NamedCode<Found> = Found & {
  readonly program: string;
  readonly text: string;
  readonly where: string;
};

/**
 * The first of the codes that the given reading finds something in, read one after the other (a reading may take its turns
 * to give other fibers theirs), with the interpreter and where the code is; none when no code holds anything.
 */
const firstNamed = <Found extends object>(codes: readonly ProgramCode[], reading: (code: string) => Effect.Effect<Option.Option<Found>>): Effect.Effect<Option.Option<NamedCode<Found>>> => {
  return Array.match(codes, {
    onEmpty: Function.constant(Effect.succeedNone),
    onNonEmpty: ([{ code, program, text, where }, ...rest]) => {
      return Effect.flatMap(
        reading(code),
        Option.match({
          onNone: () => {
            return firstNamed(rest, reading);
          },
          onSome: (held) => {
            return Effect.succeedSome<NamedCode<Found>>({
              ...held,
              program,
              text,
              where,
            });
          },
        }),
      );
    },
  });
};

/**
 * The first language interpreter a Bash command runs on code the given reading finds something in (`interpreterCode`),
 * the reading given the code and the project's folder; none when no code it runs holds anything, or a script cannot be
 * read.
 */
export const interpreterNaming = Effect.fnUntraced(function* <Found extends object>(call: ToolCall, found: ShellWrites, reading: (code: string, project: string) => Effect.Effect<Option.Option<Found>>) {
  const project = yield* projectFolder(call);
  const command = Option.getOrElse(call.toolInput.command, Function.constant(''));

  const runs = yield* Effect.forEach(
    found.interpreters,
    (run) => {
      return codeOf(run, command, found);
    },
    {
      concurrency: 1,
    },
  );

  return yield* firstNamed(Array.flatten(runs), (code) => {
    return reading(code, project);
  });
});

/**
 * The first language interpreter a Bash command runs on code that names a guarded area (`interpreterNaming`); none when
 * no code it runs names one, or a script cannot be read.
 */
export const interpreterMention = (call: ToolCall, scope: GuardedPlaces, found: ShellWrites) => {
  return interpreterNaming(call, found, (code, project) => {
    return Effect.succeed(
      codeMention(
        {
          ...scope,
          project,
        },
        code,
      ),
    );
  });
};
