import { Array, Effect, Function, Match, MutableRef, Option, PlatformError, Predicate, type Schema } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { COMMAND_POLICY_CONSTRUCTOR } from '#src/features/command/lib/command-policy-constructor.ts';
import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Decision } from '#src/features/hook/model/decision.ts';
import type { PolicyOverride } from '#src/features/hook/model/policy.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { finishedHandle, type GhReply } from '#tests/helpers/scripted-gh.ts';
import { withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * One command a scripted machine was asked to run: its words and the folder it ran in.
 */
export interface ScriptedRun {
  readonly argv: readonly string[];
  readonly cwd: Option.Option<string>;
}

/**
 * Where a screened command line runs: the Policy's root, the session's folder (the payload's `cwd`), the environment
 * the hook sees, the entry's override and the machine's programs.
 */
export interface ScreeningSetup {
  readonly cwd?: string;
  readonly environment?: {
    readonly [name in string]: string;
  };
  readonly machine?: ChildProcessSpawner.ChildProcessSpawner['Service'];
  readonly override?: PolicyOverride;
  readonly root?: string;
}

/**
 * The stand-in folder a screened line runs in when the setup names none.
 */
const STAND_IN_FOLDER = '/work/repository';

/**
 * A reply that prints the given line and exits with 0.
 */
export const printed = (line: string): GhReply => {
  return {
    exitCode: 0,
    stderr: '',
    stdout: `${line}\n`,
  };
};

/**
 * A reply that fails with the given exit code and prints nothing.
 */
export const failed = (exitCode: number): GhReply => {
  return {
    exitCode,
    stderr: 'error: no context is set\n',
    stdout: '',
  };
};

/**
 * The kind of system error of a program that does not exist.
 */
const NOT_FOUND: PlatformError.SystemErrorTag = 'NotFound';

/**
 * The failure of starting a program the machine does not have.
 */
const missingProgram = (program: string) => {
  return Effect.fail(
    PlatformError.systemError({
      _tag: NOT_FOUND,
      cause: new Error(`spawn ${program} ENOENT`),
      method: 'spawn',
      module: 'ChildProcess',
    }),
  );
};

/**
 * A machine whose programs answer as `answer` says, recording every run in `runs`; a program `answer` gives no reply
 * for cannot be started, as on a machine without it.
 */
export const scriptedMachine = (answer: (argv: readonly string[]) => Option.Option<GhReply>) => {
  const runs = MutableRef.make<readonly ScriptedRun[]>([]);

  const spawner = ChildProcessSpawner.make((command) => {
    if (!Predicate.isTagged(command, 'StandardCommand')) {
      return Effect.die(`The scripted machine runs only plain commands, not ${command._tag}`);
    }

    const run: ScriptedRun = {
      argv: [command.command, ...Array.map(command.args, globalThis.String)],
      cwd: Option.fromUndefinedOr(command.options.cwd),
    };

    MutableRef.update(runs, Array.append(run));

    return Option.match(answer(run.argv), {
      onNone: () => {
        return missingProgram(command.command);
      },
      onSome: (reply) => {
        return Effect.succeed(finishedHandle(reply));
      },
    });
  });

  return {
    runs,
    spawner,
  };
};

/**
 * A machine where `kubectl config current-context` prints the given context and every other program is missing.
 */
export const kubectlInContext = (context: string) => {
  return scriptedMachine((argv) => {
    return Option.as(
      Option.liftPredicate(argv, (words) => {
        return Option.contains(Array.head(words), 'kubectl');
      }),
      printed(context),
    );
  });
};

/**
 * A machine with no programs at all.
 */
export const EMPTY_MACHINE = scriptedMachine(Option.none);

/**
 * Screens a Bash command line with the command Policy built from the given options, as the hook runs it for a
 * `PreToolUse` call, on the given machine, and gives its Decision. Provide the session state and Node's services
 * (`SESSION_STATE_LAYER`).
 */
export const screen = Effect.fnUntraced(function* (options: Schema.Json, command: string, setup: ScreeningSetup = {}) {
  const rule = yield* Effect.fromResult(COMMAND_POLICY_CONSTRUCTOR.requireRule(options, undefined, setup.override));

  const input = HookInputSchema.cases.PreToolUse.make({
    ...preToolUse(command),
    cwd: setup.cwd ?? STAND_IN_FOLDER,
  });

  const decision: Decision = yield* rule.run(input).pipe(placedAt(setup.root ?? setup.cwd ?? STAND_IN_FOLDER), withEnvironment(setup.environment ?? {}), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, setup.machine ?? EMPTY_MACHINE.spawner));

  return decision;
});

/**
 * The tags of the Decisions for each of the given lines, screened one after another as {@link screen} does.
 */
export const screenTags = (options: Schema.Json, lines: readonly string[], setup: ScreeningSetup = {}) => {
  return Effect.forEach(
    lines,
    (line) => {
      return Effect.map(screen(options, line, setup), ({ _tag }) => {
        return _tag;
      });
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * The text the agent reads of a Decision: a refusal's reason and fix, a question's reason, a note's text; nothing for
 * an allow.
 */
export const decisionText = (decision: Decision) => {
  return Match.valueTags(decision, {
    Allow: Function.constant(''),
    Ask: ({ reason }) => {
      return reason;
    },
    BlockStop: ({ fix, reason }) => {
      return `${reason}\nFix: ${fix}`;
    },
    Context: ({ text }) => {
      return text;
    },
    Deny: ({ fix, reason }) => {
      return `${reason}\nFix: ${fix}`;
    },
  });
};
