import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Cause, Effect, FileSystem, Match, Option, Path, pipe, Predicate, type Schema, String } from 'effect';

import { AgentIdSchema, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { findProgram } from '#src/shared/api/program-lookup.ts';
import { runBundledBinCpuWithPrograms } from '#tests/helpers/bundled-bin-cpu.ts';
import { type BinRun, programsFirst, runNode } from '#tests/helpers/bundled-bin.ts';
import { ghStandIn, HANGING_GH } from '#tests/helpers/gh-stand-in.ts';
import { repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
import { repositoryConfigProject } from '#tests/helpers/repository-files.ts';

/**
 * Read, write and execute for the owner, read and execute for everyone else.
 */
const EXECUTABLE_MODE = 0o755;

/**
 * A stand-in for `df`, so that no test hangs on how full the machine's own disk is:
 * whatever it is asked about has a terabyte free, and the `worktree-health` Policy,
 * which warns of a full disk at the first call from a worktree, has nothing to say.
 */
const DF = unindent`
  #!/bin/sh
  echo 'Filesystem 1024-blocks Used Available Capacity Mounted on'
  echo '/dev/roomy 2147483648 1073741824 1073741824 50% /'
`;

/**
 * A call of a tool.
 */
export interface ToolCall {
  /**
   * What the tool is given, each field under Claude Code's name for it (`command`, `file_path`, `prompt`).
   */
  readonly input: Schema.JsonObject;
  /**
   * The tool's name, as Claude Code gives it.
   */
  readonly tool: string;
}

/**
 * The call of Bash that runs a command.
 */
export const bashCall = (command: string): ToolCall => {
  return {
    input: {
      command,
    },
    tool: 'Bash',
  };
};

/**
 * Where a tool call comes from: the main session or an agent of a type, in the main checkout (`MAIN`), in its linked
 * worktree (`WORKTREE`) or in a folder outside any repository (`OUTSIDE`).
 */
export interface Caller {
  readonly agentType: Option.Option<string>;
  readonly folder: 'MAIN' | 'OUTSIDE' | 'WORKTREE';
}

/**
 * The main session in the main checkout.
 */
export const IN_MAIN: Caller = {
  agentType: Option.none(),
  folder: 'MAIN',
};

/**
 * The main session in the linked worktree.
 */
export const IN_WORKTREE: Caller = {
  agentType: Option.none(),
  folder: 'WORKTREE',
};

/**
 * How much of a command a failed assertion shows: the longest ones hold ten thousand characters and more.
 */
const SHOWN_COMMAND = 120;

/**
 * How many hooks answer at once, each a process of its own.
 */
const HOOKS_AT_ONCE = 4;

/**
 * What a hook run wrote, and its exit code.
 */
interface HookAnswer {
  readonly exitCode: number;
  readonly stderr: string;
  readonly stdout: string;
}

/**
 * Whether the hook refused a call for the given reason. The reason tells a refusal of the Policy from another's, and
 * from a hook that failed, which ends with the same exit code.
 */
export const isRefusedFor = (reason: string): Predicate.Predicate<HookAnswer> => {
  return (answer) => {
    return answer.exitCode === 2 && pipe(answer.stderr, String.includes(reason));
  };
};

/**
 * Whether the hook let a call pass and wrote nothing: a Policy that
 * failed and let the call pass for it says so on standard error.
 */
export const isPassed: Predicate.Predicate<HookAnswer> = (answer) => {
  return answer.exitCode === 0 && String.isEmpty(answer.stderr + answer.stdout);
};

/**
 * What the `gh` of a hook run does: it answers for the pull requests of the tests
 * (`ghStandIn`), it never answers (`HANGING_GH`), or it is not there to start.
 */
export type Gh = 'answering' | 'hanging' | 'missing';

/**
 * A folder of programs holding the stand-in for `df` and, for a `gh` that is not there, a link to each program a hook
 * run starts but `gh`, so that the folder can be the whole `PATH`: the machine's own folders may hold a `gh`.
 */
const programsWithoutGh = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const programs = yield* temporaryDirectory({
    df: DF,
  });

  yield* fileSystem.chmod(path.join(programs, 'df'), EXECUTABLE_MODE);

  yield* Effect.forEach(
    ['node', 'git'],
    Effect.fnUntraced(function* (program) {
      const installed = yield* findProgram(program, []);

      const file = yield* Effect.fromOption(installed, () => {
        return new Cause.NoSuchElementError(`No program named ${program} is on the test run's PATH.`);
      });

      yield* fileSystem.symlink(file, path.join(programs, program));
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );

  return programs;
});

/**
 * A folder of programs holding the stand-in for `df` and the given one for `gh`.
 */
const standInPrograms = Effect.fnUntraced(function* (gh: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const programs = yield* temporaryDirectory({
    df: DF,
    gh,
  });

  yield* Effect.forEach(
    ['df', 'gh'],
    (program) => {
      return fileSystem.chmod(path.join(programs, program), EXECUTABLE_MODE);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return programs;
});

/**
 * A folder of programs holding the stand-in for `df` and the `gh` that answers for the pull requests of the tests.
 */
const answeringPrograms = Effect.gen(function* () {
  const gh = yield* ghStandIn;

  return yield* standInPrograms(gh);
});

/**
 * The environment of a hook run with the given `gh`: its stand-ins in front of every other program, or, for a `gh`
 * that is not there, a folder without one as the only folder of programs.
 */
const programsWith = (gh: Gh) => {
  return Match.value(gh).pipe(
    Match.when('answering', () => {
      return Effect.flatMap(answeringPrograms, programsFirst);
    }),
    Match.when('hanging', () => {
      return Effect.flatMap(standInPrograms(HANGING_GH), programsFirst);
    }),
    Match.when('missing', () => {
      return Effect.map(programsWithoutGh, (programs) => {
        return {
          PATH: programs,
        };
      });
    }),
    Match.exhaustive,
  );
};

/**
 * The text a call's input holds in a field the kit reads by name, none where it holds none.
 */
const textAt = (input: Schema.JsonObject, field: string) => {
  return pipe(Option.fromUndefinedOr(input[field]), Option.filter(Predicate.isString));
};

/**
 * A caller's call of a tool, as the hook reads it.
 */
const hookInputOf = ({ agentType, folder }: Caller, { input, tool }: ToolCall) => {
  return HookInputSchema.cases.PreToolUse.make({
    ...preToolUse(''),
    agentId: Option.as(agentType, AgentIdSchema.make('agent-1')),
    agentType,
    cwd: folder,
    toolInput: {
      command: textAt(input, 'command'),
      filePath: textAt(input, 'file_path'),
      notebookPath: textAt(input, 'notebook_path'),
      raw: input,
    },
    toolName: tool,
  });
};

/**
 * A project holding a copy of the repository's own `harness.config.ts`, and the payload of a caller's tool call there.
 * The folders the calls run in are temporary: a repository with a linked worktree at `.claude/worktrees/agent`, and one
 * outside it. A call's input names them as a {@link Caller} does.
 */
const repositoryCalls = Effect.gen(function* () {
  const { main, worktree } = yield* repositoryWithWorktree(false);
  const outside = yield* temporaryDirectory();
  const project = yield* repositoryConfigProject();

  /**
   * A text with the folders it names filled in.
   */
  const filled = (text: string) => {
    return pipe(text, String.replaceAll('WORKTREE', worktree), String.replaceAll('OUTSIDE', outside), String.replaceAll('MAIN', main));
  };

  return {
    payloadOf: (caller: Caller, call: ToolCall) => {
      return Effect.map(hookPayloadOf(hookInputOf(caller, call)), filled);
    },
    project,
  };
});

/**
 * The commands of a caller's Bash calls that the bundled hook, under the repository's own configuration, does not
 * answer as expected, each with its answer, where the hook's `gh` is the given one; a test asserts that there are none.
 */
export const straysWith = (gh: Gh) => {
  return Effect.fnUntraced(function* (caller: Caller, commands: readonly string[], isExpected: Predicate.Predicate<HookAnswer>) {
    const { payloadOf, project } = yield* repositoryCalls;
    const env = yield* programsWith(gh);

    const run: BinRun = {
      bin: Option.none(),
      env,
      nodeOptions: [],
      project: Option.some(project),
    };

    const answers = yield* Effect.forEach(
      commands,
      Effect.fnUntraced(function* (command) {
        const answer = yield* runNode(run, ['hook', 'PreToolUse'], payloadOf(caller, bashCall(command)));

        return {
          answer,
          command: pipe(command, String.slice(0, SHOWN_COMMAND)),
        };
      }),
      {
        concurrency: HOOKS_AT_ONCE,
      },
    );

    return Array.filter(answers, ({ answer }) => {
      return !isExpected(answer);
    });
  });
};

/**
 * The commands of a caller's Bash calls that the bundled hook, under the repository's own configuration, does not
 * answer as expected ({@link straysWith}), where its `gh` answers for the pull requests of the tests.
 */
export const strays = straysWith('answering');

/**
 * A call that carries the input of another where no Policy searches it, beside a
 * command that they all let through at once. It is a Bash call for every tool, since
 * the `brief-attribution` Policy reads each field of a call that hands work out.
 */
const unreadCall = ({ input }: ToolCall): ToolCall => {
  return {
    input: {
      command: 'true',
      unread: input,
    },
    tool: 'Bash',
  };
};

/**
 * What the bundled hook, under the repository's own configuration, answers a caller's tool call, with
 * the CPU time its process used, and the same for the call's input left unread ({@link unreadCall}).
 */
export const timedAnswer = Effect.fnUntraced(function* (caller: Caller, call: ToolCall) {
  const { payloadOf, project } = yield* repositoryCalls;
  const programs = yield* answeringPrograms;

  /**
   * What the hook answers a call of the caller, with its CPU time.
   */
  const answerTo = (asked: ToolCall) => {
    return runBundledBinCpuWithPrograms(programs)(project, ['hook', 'PreToolUse'], payloadOf(caller, asked));
  };

  // The first hook of a project compiles its configuration, and
  // the first in a worktree checks it, which no later one does.
  yield* answerTo(unreadCall(call));

  // One after the other, so that neither slows the other.
  const answer = yield* answerTo(call);
  const unread = yield* answerTo(unreadCall(call));

  return {
    ...answer,
    unread,
  };
});
