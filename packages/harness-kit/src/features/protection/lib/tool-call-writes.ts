import { Array, Context, Effect, Function, MutableHashMap, Option, Path, pipe, Record } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';
import type { Variables } from '#src/features/protection/model/line-variables.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';
import type { ShellWrites } from '#src/features/protection/model/shell-writes.ts';
import type { Unresolved } from '#src/features/protection/model/write-resolution.ts';
import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';

/**
 * A word in raw command text that may write a file: a redirection, a program that writes or changes the files it is
 * given (`argv-writes.ts`), or an action of `find` that writes its list into a file.
 */
export const WRITE_MARKER = />|\b(?:chgrp|chmod|chown|cp|dd|gsed|install|ln|mv|perl|rm|rsync|ruby|sed|shred|tee|touch|truncate|unlink)\b|-f(?:ls|print0?|printf)\b/u;

/**
 * The reader of a Bash command's writes, with the shell parser it reads the command by, loaded on the first Bash call
 * whose writes a Policy asks for, so no other hook call loads the parser for it.
 */
const shellWriteReader = loadChunk(() => {
  return import('#src/features/protection/model/shell-writes.ts');
});

/**
 * What the process has read of the Bash commands it was asked about, by folder, environment and command: the bin
 * answers one hook call per process, so `self-protection` and `protected-paths` share one reading of the call's command
 * and none outlives the call. Reading a command is pure, so a test may share it too.
 */
export const ShellWritesRead = Context.Reference<MutableHashMap.MutableHashMap<string, ShellWrites>>('@studio/harness-kit/features/protection/lib/tool-call-writes/ShellWritesRead', {
  defaultValue: MutableHashMap.empty,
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
 * What a Bash call's command writes and runs (`shellWrites`), read once per process for each folder, environment and
 * command (`ShellWritesRead`), so the guards of one hook call share it.
 */
const bashWrites = Effect.fnUntraced(function* (call: ToolUse) {
  const environment = yield* lineEnvironment(call);
  const command = Option.getOrElse(call.toolInput.command, Function.constant(''));
  const shellWritesRead = yield* ShellWritesRead;
  const variables: Variables = environment;
  const key = Array.join([call.cwd, ...Array.flatten(Record.toEntries(variables)), command], '\u0000');

  return yield* Option.match(MutableHashMap.get(shellWritesRead, key), {
    onNone: () => {
      return Effect.map(shellWriteReader, ({ shellWrites }) => {
        const found = shellWrites(command, {
          cwd: call.cwd,
          environment,
        });

        MutableHashMap.set(shellWritesRead, key, found);

        return found;
      });
    },
    onSome: Effect.succeed,
  });
});

/**
 * The files a tool call would write and, for a Bash command the parser cannot read completely, its raw text.
 */
export const callWrites = Effect.fnUntraced(function* (call: ToolUse) {
  if (call.toolName !== 'Bash') {
    const edited = yield* editedFile(call);

    const writes: ShellWrites = {
      hidden: Option.none<string>(),
      patterns: [],
      resolved: [],
      substituted: [],
      unparsed: Option.none<string>(),
      unresolved: [],
      writes: Option.toArray(edited),
    };

    return writes;
  }

  return yield* bashWrites(call);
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

/**
 * How many unresolved constructs a question lists before it counts the rest.
 */
const LISTED_UNRESOLVED = 4;

/**
 * The unresolved constructs of a Bash command and the given ones, as a question lists them: each as its text and why,
 * the first few, then how many more; and the parser's failure to read the command completely.
 */
const unresolvedItems = (found: ShellWrites, extra: readonly Unresolved[]) => {
  const all = Array.dedupeWith([...extra, ...found.unresolved], (left, right) => {
    return left.text === right.text && left.why === right.why;
  });

  const listed = Array.map(Array.take(all, LISTED_UNRESOLVED), ({ text, why }) => {
    return `\`${text}\` (${why})`;
  });

  const rest = all.length - LISTED_UNRESOLVED;
  const more = rest > 0 ? [`${rest} more`] : [];
  const unparsed = Option.isSome(found.unparsed) ? ['the command as a whole, which the shell parser could not read completely'] : [];

  return [...unparsed, ...listed, ...more];
};

/**
 * The question a guard asks the user about a Bash command whose writes or evaluated code it cannot resolve (`found`
 * and `extra`, such as a pattern that may name a guarded file): what it could not resolve, and what it guards; none when
 * it resolved everything. A guard lets a Bash call through on its own only when every write it can make resolves to a
 * literal path outside what it guards and the command evaluates no data as code.
 */
export const unresolvedQuestion = (found: ShellWrites, extra: readonly Unresolved[], guards: string): Option.Option<string> => {
  const items = unresolvedItems(found, extra);

  return Option.map(Option.liftPredicate(items, Array.isReadonlyArrayNonEmpty), (listed) => {
    return `harness-kit cannot tell what this command writes or runs: ${Array.join(listed, '; ')}. It lets a Bash call through on its own only when every write resolves to a literal path outside ${guards} and the command runs no data as code, so it asks you: allow it only if none of this touches ${guards}.`;
  });
};
