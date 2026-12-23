import { Array, Cause, Console, Effect, Exit, Formatter, Function, Inspectable, Layer, Logger, Option, Predicate, References, Stdio } from 'effect';
import { TestConsole } from 'effect/testing';

import { PolicySource } from '#src/features/config/lib/policy-source.ts';
import { CONSOLE_LOGGER } from '#src/features/hook/lib/debug-log.ts';
import { answerHook } from '#src/features/hook/lib/hook-answer.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';
import { hookPayloadOf } from '#src/features/testing/lib/hook-payloads.ts';
import { hookStdio } from '#src/shared/lib/hook-stdio.ts';

/**
 * What a hook answered Claude Code: its exit code (0, or 2 to refuse), and what it wrote to standard output and
 * standard error, each line joined by a line break.
 */
export interface HookRun {
  readonly exitCode: 0 | 2;
  readonly stderr: string;
  readonly stdout: string;
}

/**
 * The Policies a hook runs for the given configuration: the file at a path loaded as the hook loads it (the broken
 * configuration's Policies when it cannot be used) with the kit's own after it, or the given Policies as they are.
 */
const policiesOf = (config: readonly Policy[] | string) => {
  if (Predicate.isString(config)) {
    return Effect.flatMap(PolicySource.make, (source) => {
      return source.policiesFor(Option.some(config));
    });
  }

  return Effect.succeed(
    HookPolicies.of({
      policies: config,
    }),
  );
};

/**
 * The lines a console captured, as one text.
 */
const linesText = (lines: readonly unknown[]) => {
  return Array.join(
    Array.map(lines, (line) => {
      return Inspectable.toStringUnknown(line);
    }),
    '\n',
  );
};

/**
 * What the hook writes to standard error for the way it ended: nothing when it answered, the message of a refusal or
 * an unreadable payload, the whole cause of anything else.
 */
const failureText = (
  exit: Exit.Exit<
    void,
    {
      readonly message: string;
    }
  >,
) => {
  return Exit.match(exit, {
    onFailure: (cause) => {
      return Option.match(Cause.findErrorOption(cause), {
        onNone: () => {
          return [Cause.pretty(cause)];
        },
        onSome: (failure) => {
          return [failure.message];
        },
      });
    },
    onSuccess: Function.constant([]),
  });
};

/**
 * The parts of one console call as one line: a text as it is and anything else formatted, so the annotations a log
 * line carries (the Policy and the problem of `policy_failed_open`) read as their fields; joined by a space, as Node's
 * console joins them.
 */
const callLine = (parts: readonly unknown[]) => {
  return Array.join(
    Array.map(parts, (part) => {
      if (Predicate.isString(part)) {
        return part;
      }

      return Formatter.format(part);
    }),
    ' ',
  );
};

/**
 * The given console with each `log` and `error` call captured as one line.
 */
const callsJoined = (console: TestConsole.TestConsole): Console.Console => {
  return {
    ...console,
    error: (...parts: readonly unknown[]) => {
      console.error(callLine(parts));
    },
    log: (...parts: readonly unknown[]) => {
      console.log(callLine(parts));
    },
  };
};

/**
 * Runs the hook for a call as Claude Code would, in the test's process: with the configuration at the given path,
 * loaded as the hook loads it, or with the given Policies; the call's payload on standard input. Gives the exit code
 * and what the hook wrote, the logs of Policies that failed open included, logged as the bin logs them (without debug
 * lines, `CONSOLE_LOGGER`) and each console call on one line, its parts joined by a space as Node's console joins them
 * and an object among them formatted, so a `policy_failed_open` line names the Policy and its problem.
 * Provide `NodeServices.layer` (a configuration is read from the file system) and a `SessionState`, such as
 * `inMemorySessionState`.
 */
export const runHook = Effect.fn('runHook')(function* (config: readonly Policy[] | string, input: HookInput) {
  const console = yield* TestConsole.make;
  const payload = yield* hookPayloadOf(input);
  const policies = yield* policiesOf(config);
  const loggers = yield* Layer.build(Logger.layer([CONSOLE_LOGGER]));

  const exit = yield* answerHook(input._tag).pipe(
    Effect.provideService(Stdio.Stdio, hookStdio(payload)),
    Effect.provideService(HookPolicies, policies),
    Effect.provideService(Console.Console, callsJoined(console)),
    Effect.provideService(References.LogToStderr, true),
    Effect.provideContext(loggers),
    Effect.exit,
  );

  const stdout = yield* console.logLines;
  const stderr = yield* console.errorLines;

  const run: HookRun = {
    exitCode: Exit.isSuccess(exit) ? 0 : 2,
    stderr: linesText([...stderr, ...failureText(exit)]),
    stdout: linesText(stdout),
  };

  return run;
}, Effect.scoped);
