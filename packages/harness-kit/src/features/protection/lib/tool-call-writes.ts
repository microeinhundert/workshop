import { Array, Effect, Function, Option, Path, pipe } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';
import type { ShellWrites } from '#src/features/protection/model/shell-writes.ts';
import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';

/**
 * A word in raw command text that may write a file: a redirection, or a program that writes the files it is given.
 */
export const WRITE_MARKER = />|\b(?:cp|dd|gsed|install|ln|mv|perl|rm|rsync|ruby|sed|shred|tee|truncate|unlink)\b/u;

/**
 * The reader of a Bash command's writes, with the shell parser it reads the command by, loaded on the first Bash call
 * whose writes a Policy asks for, so no other hook call loads the parser for it.
 */
const shellWriteReader = loadChunk(() => {
  return import('#src/features/protection/model/shell-writes.ts');
});

/**
 * A `PreToolUse` call.
 */
export type ToolCall = Extract<
  HookInput,
  {
    readonly _tag: 'PreToolUse';
  }
>;

/**
 * A `PreToolUse` or `PostToolUse` call: a tool call before or after it runs.
 */
export type ToolUse = Extract<
  HookInput,
  {
    readonly _tag: 'PostToolUse' | 'PreToolUse';
  }
>;

/**
 * The folder the session works in: `CLAUDE_PROJECT_DIR`, else the call's folder.
 */
export const projectFolder = Effect.fnUntraced(function* (input: HookInput) {
  const path = yield* Path.Path;
  const project = yield* sessionVariable('CLAUDE_PROJECT_DIR');

  return path.resolve(Option.getOrElse(project, Function.constant(input.cwd)));
});

/**
 * The environment a Bash command's words are expanded in: the project folder, and the home folder when it is known.
 */
const lineEnvironment = Effect.fnUntraced(function* (call: ToolUse) {
  const project = yield* projectFolder(call);
  const home = yield* sessionVariable('HOME');

  return Option.match(home, {
    onNone: () => {
      return {
        CLAUDE_PROJECT_DIR: project,
      };
    },
    onSome: (folder) => {
      return {
        CLAUDE_PROJECT_DIR: project,
        HOME: folder,
      };
    },
  });
});

/**
 * The file an editing tool call names, as written (`file_path`, or `notebook_path` for a notebook), if the call is one.
 */
export const editedTarget = (call: ToolUse) => {
  return pipe(
    Option.orElse(call.toolInput.filePath, () => {
      return call.toolInput.notebookPath;
    }),
    Option.filter(() => {
      return Array.contains(EDITING_TOOLS, call.toolName);
    }),
  );
};

/**
 * The file an editing tool call writes, if the call is one.
 */
const editedFile = Effect.fnUntraced(function* (call: ToolUse) {
  const path = yield* Path.Path;

  return pipe(
    editedTarget(call),
    Option.map((file): FileWrite => {
      return {
        form: `the ${call.toolName} tool`,
        path: path.resolve(call.cwd, file),
        removal: false,
      };
    }),
  );
});

/**
 * The files a tool call would write and, for a Bash command the parser cannot read completely, its raw text.
 */
export const callWrites = Effect.fnUntraced(function* (call: ToolUse) {
  if (call.toolName !== 'Bash') {
    const edited = yield* editedFile(call);

    const writes: ShellWrites = {
      hidden: Option.none<string>(),
      substituted: [],
      unparsed: Option.none<string>(),
      writes: Option.toArray(edited),
    };

    return writes;
  }

  const environment = yield* lineEnvironment(call);
  const { shellWrites } = yield* shellWriteReader;

  return shellWrites(Option.getOrElse(call.toolInput.command, Function.constant('')), {
    cwd: call.cwd,
    environment,
  });
});

/**
 * Why a guard refuses a command that hides a command substitution in text bash evaluates, `text`.
 */
export const hiddenCodeReason = (text: string) => {
  return `The command makes bash evaluate \`${text}\` (as arithmetic, a subscripted name, a prompt or code), which runs a command substitution no parser reads as one, so harness-kit cannot tell what it writes.`;
};

/**
 * The step that clears the refusal of a command that hides a command substitution in text bash evaluates.
 */
export const HIDDEN_CODE_FIX = 'Run the command inside the substitution as a command of its own and use its result, so harness-kit can read what runs.';
