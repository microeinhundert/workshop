import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Option, Path, pipe, type Predicate, String } from 'effect';

import { hookPayloadOf } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinCpuWithPrograms } from '#tests/helpers/bundled-bin-cpu.ts';
import { runBundledBinWithPrograms } from '#tests/helpers/bundled-bin.ts';
import { bashFromSubagent, bashIn } from '#tests/helpers/command-guards.ts';
import { repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
import { repositoryConfigProject } from '#tests/helpers/repository-files.ts';

/**
 * Read, write and execute for the owner, read and execute for everyone else.
 */
const EXECUTABLE_MODE = 0o755;

/**
 * The pull requests of the tests, by the branch the stand-in `gh` says each merges into; it knows no `unknown` one.
 */
export const PULL_REQUESTS = {
  intoBranch: 2336,
  intoMain: 2335,
  unknown: 2337,
};

/**
 * A stand-in for `gh`, so that no test asks GitHub: it answers the one question the `merge-target` Policy asks, and
 * fails for a pull request it does not know as `gh` does.
 */
const GH = unindent`
  #!/bin/sh
  case "$2" in
    */pulls/${PULL_REQUESTS.intoMain}) echo 'base=main' ;;
    */pulls/${PULL_REQUESTS.intoBranch}) echo 'base=feature' ;;
    *) echo 'gh: Not Found (HTTP 404)' >&2; exit 1 ;;
  esac
`;

/**
 * A stand-in for `df`, so that no test hangs on how full the machine's own disk is: whatever it is asked about has a
 * terabyte free, and the `worktree-health` Policy, which warns of a full disk at the first call from a worktree, has
 * nothing to say.
 */
const DF = unindent`
  #!/bin/sh
  echo 'Filesystem 1024-blocks Used Available Capacity Mounted on'
  echo '/dev/roomy 2147483648 1073741824 1073741824 50% /'
`;

/**
 * Where a Bash call comes from: the main session or an agent of a type, in the main checkout (`MAIN`), in its linked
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
 * Whether the hook let a call pass and wrote nothing: a Policy that failed and let the call pass for it says so on
 * standard error.
 */
export const isPassed: Predicate.Predicate<HookAnswer> = (answer) => {
  return answer.exitCode === 0 && String.isEmpty(answer.stderr + answer.stdout);
};

/**
 * A folder of programs holding the stand-ins for `df` and `gh`.
 */
const standInPrograms = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const programs = yield* temporaryDirectory({
    df: DF,
    gh: GH,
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
 * A project holding a copy of the repository's own `harness.config.ts`, and the payload of a caller's Bash call there.
 * The folders the calls run in are temporary: a repository with a linked worktree at `.claude/worktrees/agent`, and one
 * outside it. A command names them as a {@link Caller} does.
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
    payloadOf: ({ agentType, folder }: Caller, command: string) => {
      const call = Option.match(agentType, {
        onNone: () => {
          return bashIn(filled(command), filled(folder));
        },
        onSome: (agent) => {
          return bashFromSubagent(filled(command), agent, filled(folder));
        },
      });

      return hookPayloadOf(call);
    },
    project,
  };
});

/**
 * The commands of a caller's Bash calls that the bundled hook, under the repository's own configuration, does not
 * answer as expected, each with its answer; a test asserts that there are none.
 */
export const strays = Effect.fnUntraced(function* (caller: Caller, commands: readonly string[], isExpected: Predicate.Predicate<HookAnswer>) {
  const { payloadOf, project } = yield* repositoryCalls;
  const programs = yield* standInPrograms;

  const answers = yield* Effect.forEach(
    commands,
    Effect.fnUntraced(function* (command) {
      const answer = yield* runBundledBinWithPrograms(programs)(project, ['hook', 'PreToolUse'], payloadOf(caller, command));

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

/**
 * What the bundled hook, under the repository's own configuration, answers a caller's Bash call of a command, with the
 * CPU time its process used.
 */
export const timedAnswer = Effect.fnUntraced(function* (caller: Caller, command: string) {
  const { payloadOf, project } = yield* repositoryCalls;
  const programs = yield* standInPrograms;

  return yield* runBundledBinCpuWithPrograms(programs)(project, ['hook', 'PreToolUse'], payloadOf(caller, command));
});
