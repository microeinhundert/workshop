import { Array, Effect, Function, Option, Path, pipe } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';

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
 * The file an editing tool call writes, as an absolute path, if the call is one.
 */
export const editedFile = Effect.fnUntraced(function* (call: ToolUse) {
  const path = yield* Path.Path;

  return pipe(
    editedTarget(call),
    Option.map((file): FileWrite => {
      return {
        form: `the ${call.toolName} tool`,
        path: path.resolve(call.cwd, file),
      };
    }),
  );
});
