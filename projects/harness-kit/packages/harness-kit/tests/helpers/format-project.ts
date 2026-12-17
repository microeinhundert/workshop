import { unindent } from '@microeinhundert/effect-kit';
import { type FileTree, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Option, Path, pipe, Schema, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { type HookInput, HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Verdict } from '#src/features/hook/model/verdict.ts';
import { projectPolicies, protectedProject, type SessionVariables } from '#tests/helpers/protected-project.ts';

/**
 * Read, write and execute for the owner, read and execute for everyone else.
 */
const EXECUTABLE_MODE = 0o755;

/**
 * A repository whose configuration formats edited files, with stand-in formatters that record each call.
 */
export interface FormatProject {
  readonly bin: string;
  readonly home: string;
  /**
   * Where the stand-in formatters record each call, one line each: the program's name, the folder it ran in and its
   * arguments.
   */
  readonly log: string;
  readonly root: string;
  readonly variables: SessionVariables;
}

/**
 * The files of a stand-in formatter project: the formatter programs inside the repository
 * (`node_modules/.bin/prettier`), the programs on `PATH` (`bundle`, `standardrb`) and the other files.
 */
export interface FormatProjectFiles {
  readonly files?: FileTree;
  readonly inRepository?: readonly string[];
  readonly onPath?: readonly string[];
}

/**
 * A stand-in formatter that records its call in the given log and leaves the file as it is.
 */
const recordingFormatter = (log: string) => {
  return unindent`
    #!/bin/sh
    printf '%s\\n' "\${0##*/} in \${PWD}: $*" >> '${log}'
  `;
};

/**
 * Writes a recording formatter at each of the given paths below a folder.
 */
const writeFormatters = Effect.fnUntraced(function* (folder: string, programs: readonly string[], log: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    programs,
    (program) => {
      return Effect.gen(function* () {
        yield* writeFiles(folder, {
          [program]: recordingFormatter(log),
        });

        yield* fileSystem.chmod(path.join(folder, program), EXECUTABLE_MODE);
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * A git working copy whose `harness.config.json` holds the given configuration, with recording formatters in it and on
 * a `PATH` of their own, which is the only folder on the session's `PATH`.
 */
export const formatProject = Effect.fnUntraced(function* (config: Schema.Json, { files = {}, inRepository = [], onPath = [] }: FormatProjectFiles = {}) {
  const path = yield* Path.Path;
  const project = yield* protectedProject(config, files);
  const bin = yield* temporaryDirectory();
  const log = path.join(bin, 'formatted.log');

  yield* writeFormatters(project.root, inRepository, log);
  yield* writeFormatters(bin, onPath, log);

  const made: FormatProject = {
    bin,
    home: project.home,
    log,
    root: project.root,
    variables: {
      PATH: bin,
    },
  };

  return made;
});

/**
 * A `PostToolUse` call of the given editing tool on the given file, from the given folder.
 */
export const editedIn = (cwd: string, file: string, toolName = 'Edit'): HookInput => {
  return HookInputSchema.cases.PostToolUse.make({
    agentId: Option.none(),
    agentType: Option.none(),
    cwd,
    sessionId: SessionIdSchema.make('session-1'),
    toolInput: {
      command: Option.none(),
      filePath: Option.some(file),
      notebookPath: Option.none(),
      raw: {},
    },
    toolName,
    toolResponse: Option.none(),
    toolUseId: Option.none(),
    transcriptPath: '/work/transcript.jsonl',
  });
};

/**
 * What the project's Policies did with a call: the Verdict, each formatter call they made (`<program> in <folder>:
 * <arguments>`) and the lines written to standard error.
 */
export interface FormatOutcome {
  readonly calls: readonly string[];
  readonly stderr: readonly string[];
  readonly verdict: Verdict;
}

/**
 * The formatter calls the log holds, one per line; none when nothing ran.
 */
const formatterCalls = Effect.fnUntraced(function* (log: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const exists = yield* fileSystem.exists(log);

  if (!exists) {
    return Array.empty<string>();
  }

  const text = yield* fileSystem.readFileString(log);

  return pipe(text, String.trimEnd, String.split('\n'));
});

/**
 * Reads what the Policies printed on standard error: one text per print.
 */
const decodePrinted = Schema.decodeUnknownEffect(Schema.Array(Schema.String));

/**
 * Loads the project's Policies as a hook in it does and answers the given call with them; the lines on standard error
 * are those this call wrote, since a suite's tests share one test console.
 */
export const formatOutcome = Effect.fn('formatOutcome')(function* (project: FormatProject, call: HookInput) {
  const list = yield* projectPolicies(project, project.variables);

  const before = yield* Effect.flatMap(TestConsole.errorLines, decodePrinted);
  const verdict = yield* dispatchHook(list.policies, call);
  const after = yield* Effect.flatMap(TestConsole.errorLines, decodePrinted);
  const stderr = Array.drop(after, before.length);
  const calls = yield* formatterCalls(project.log);

  const outcome: FormatOutcome = {
    calls,
    stderr,
    verdict,
  };

  return outcome;
});

/**
 * A configuration with one `format-on-edit` entry with the given formatters, its other fields (`stack`, `whenFile`)
 * the given ones.
 */
export const formatConfig = (formatters: readonly Schema.Json[], fields: { readonly [Key in string]: Schema.Json } = {}): Schema.Json => {
  return {
    policies: [
      {
        id: 'format',
        options: {
          formatters,
        },
        use: 'format-on-edit',
        ...fields,
      },
    ],
  };
};

/**
 * What a project's Policies did after an `Edit` of the given file, a path relative to the project's root or absolute,
 * with the project's root.
 */
export const afterEdit = Effect.fnUntraced(function* (config: Schema.Json, files: FormatProjectFiles, file: string) {
  const project = yield* formatProject(config, files);
  const outcome = yield* formatOutcome(project, editedIn(project.root, file));

  return {
    ...outcome,
    root: project.root,
  };
});

/**
 * Writes an executable script with the given body as a program on the project's `PATH`.
 */
export const writeProgram = Effect.fnUntraced(function* (project: FormatProject, name: string, script: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const program = path.join(project.bin, name);

  yield* fileSystem.writeFileString(program, script);
  yield* fileSystem.chmod(program, EXECUTABLE_MODE);
});

/**
 * A configuration that formats every file with `tidy` from `PATH`, with the given deadline.
 */
const tidyConfig = (deadlineMillis = 10_000) => {
  return {
    policies: [
      {
        id: 'format',
        options: {
          deadlineMillis,
          formatters: [
            {
              glob: '**/*',
              run: ['tidy', '{file}'],
            },
          ],
        },
        use: 'format-on-edit',
      },
    ],
  };
};

/**
 * A project formatted by `tidy`, which is on `PATH` and holds `app.ts`.
 */
export const tidyProject = (deadlineMillis?: number) => {
  return formatProject(tidyConfig(deadlineMillis), {
    files: {
      'app.ts': '',
    },
    onPath: ['tidy'],
  });
};

/**
 * The fields of a Bash call with the given command, from the given folder, with the id Claude Code gives the call, if
 * it gives one.
 */
const bashFields = (cwd: string, command: string, toolUseId: Option.Option<string>) => {
  return {
    agentId: Option.none(),
    agentType: Option.none(),
    cwd,
    sessionId: SessionIdSchema.make('session-1'),
    toolInput: {
      command: Option.some(command),
      filePath: Option.none(),
      notebookPath: Option.none(),
      raw: {},
    },
    toolName: 'Bash',
    toolResponse: Option.none(),
    toolUseId,
    transcriptPath: '/work/transcript.jsonl',
  };
};

/**
 * A `PreToolUse` call of Bash with the given command, from the given folder, without an id of the call unless one is
 * given.
 */
export const bashBefore = (cwd: string, command: string, toolUseId: Option.Option<string> = Option.none()): HookInput => {
  return HookInputSchema.cases.PreToolUse.make(bashFields(cwd, command, toolUseId));
};

/**
 * The `PostToolUse` call that answers {@link bashBefore}.
 */
export const bashAfter = (cwd: string, command: string, toolUseId: Option.Option<string> = Option.none()): HookInput => {
  return HookInputSchema.cases.PostToolUse.make(bashFields(cwd, command, toolUseId));
};
