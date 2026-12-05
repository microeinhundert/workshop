import { Array, Effect, FileSystem, Function, Option } from 'effect';

import { projectFolder, type ToolCall } from '#src/features/protection/lib/tool-call-writes.ts';
import type { InterpreterRun } from '#src/features/protection/model/interpreter-runs.ts';
import { codeMention, type CodeScope, type ProtectedArea, type ProtectedPlaces } from '#src/features/protection/model/protected-areas.ts';
import type { ShellWrites } from '#src/features/protection/model/shell-writes.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * Code an interpreter run holds, and where it is.
 */
interface RunCode {
  readonly code: string;
  readonly where: string;
}

/**
 * Code an interpreter run holds with the interpreter that runs it.
 */
interface ProgramCode extends RunCode {
  readonly program: string;
}

/**
 * Code an interpreter runs that names a guarded area: the interpreter, where the code is (as a refusal says it), the
 * area and the place the code names.
 */
export interface InterpreterMention {
  readonly area: ProtectedArea;
  readonly mention: string;
  readonly program: string;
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
 * The script an interpreter run executes, when its file can be read.
 */
const scriptCode = Effect.fnUntraced(function* (run: InterpreterRun) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* Option.match(run.script, {
    onNone: () => {
      return Effect.succeed(Option.none<RunCode>());
    },
    onSome: (file) => {
      return Effect.map(absentWhenUnreadable(fileSystem.readFileString(file)), (code) => {
        return Option.map(code, (text): RunCode => {
          return {
            code: text,
            where: `the script ${file}`,
          };
        });
      });
    },
  });
});

/**
 * The code an interpreter run holds: its inline code, the script it runs when that file can be read, and, for one that
 * reads its code from its input, the whole command, which holds the heredoc or the command that feeds it.
 */
const interpreterCode = Effect.fnUntraced(function* (run: InterpreterRun, command: string) {
  const script = yield* scriptCode(run);

  const inline = Option.map(run.inline, (code): RunCode => {
    return {
      code,
      where: 'inline code',
    };
  });

  const input: readonly RunCode[] = run.stdin
    ? [
        {
          code: command,
          where: 'code it reads from its input',
        },
      ]
    : [];

  return [...Option.toArray(inline), ...Option.toArray(script), ...input];
});

/**
 * The code an interpreter run holds, each with the interpreter.
 */
const codeOf = (run: InterpreterRun, command: string) => {
  return Effect.map(interpreterCode(run, command), (codes) => {
    return Array.map(codes, (held) => {
      return {
        ...held,
        program: run.program,
      };
    });
  });
};

/**
 * The place of a guarded area that a run's code names, if any.
 */
const mentionIn = (scope: CodeScope) => {
  return ({ code, program, where }: ProgramCode) => {
    return Option.map(codeMention(scope, code), (mentioned): InterpreterMention => {
      return {
        ...mentioned,
        program,
        where,
      };
    });
  };
};

/**
 * The first language interpreter a Bash command runs on code that names a guarded area (`interpreterCode`); none when
 * no code it runs names one, or a script cannot be read.
 */
export const interpreterMention = Effect.fnUntraced(function* (call: ToolCall, scope: GuardedPlaces, found: ShellWrites) {
  const project = yield* projectFolder(call);
  const command = Option.getOrElse(call.toolInput.command, Function.constant(''));

  const runs = yield* Effect.forEach(
    found.interpreters,
    (run) => {
      return codeOf(run, command);
    },
    {
      concurrency: 1,
    },
  );

  return Array.findFirst(
    Array.flatten(runs),
    mentionIn({
      ...scope,
      project,
    }),
  );
});
