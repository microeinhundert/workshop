import { Array, Duration, Effect, Function, Match, Option, pipe, Predicate } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import type { Verdict } from '#src/features/hook/model/verdict.ts';
import { KeepAwakeProcesses } from '#src/features/power/api/keep-awake-processes.ts';
import { commandLineOf, decodeKeepAwakeRecord, DEFAULT_KEEP_AWAKE_COMMANDS, encodeKeepAwakeRecord, isRecordedProcess, type KeepAwakeCommand, type KeepAwakeOptions, type KeepAwakeRecord, keepAwakeStep } from '#src/features/power/model/keep-awake.ts';
import type { KeepAwakeFailed } from '#src/features/power/model/power-failures.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import type { SessionCall } from '#src/features/session/api/state-entry.ts';

/**
 * The session state entry that is the session's PID file: the keep-awake process it holds.
 */
const PID_FILE = 'keep-awake';

/**
 * How long the keep-awake Policy's work after a Verdict may take: a release (`ps`, then `kill` and up to a second for
 * the process to end), a start and a write.
 */
export const KEEP_AWAKE_TIMEOUT = Duration.seconds(5);

/**
 * The keep-awake process the session's PID file records, if any; a file that is no record names none.
 */
const recorded = Effect.fnUntraced(function* (call: SessionCall) {
  const sessionState = yield* SessionState;
  const text = yield* sessionState.read(call, PID_FILE);

  return yield* pipe(Option.map(text, decodeKeepAwakeRecord), Effect.transposeOption, Effect.option, Effect.map(Option.flatten));
});

/**
 * Stops the recorded process if it still is the one the kit started: same PID, start time and command.
 */
const stopRecorded = Effect.fnUntraced(function* (record: KeepAwakeRecord) {
  const keepAwakeProcesses = yield* KeepAwakeProcesses;
  const info = yield* keepAwakeProcesses.inspect(record.pid);

  if (
    Option.exists(info, (process) => {
      return isRecordedProcess(record, process);
    })
  ) {
    yield* keepAwakeProcesses.stop(record.pid);
  }
});

/**
 * Releases the session's keep-awake process: stops the process its PID file records, only while it still is that
 * process, so a PID handed since to another program or to another session's keep-awake process is left alive; then
 * removes the PID file.
 */
export const releaseKeepAwake = Effect.fn('releaseKeepAwake')(function* (call: SessionCall) {
  const sessionState = yield* SessionState;
  const record = yield* recorded(call);

  if (Option.isSome(record)) {
    yield* stopRecorded(record.value);
  }

  yield* sessionState.remove(call, PID_FILE);
});

/**
 * Starts the first of the commands whose program is installed, with the command it started; none when none is.
 */
const startFirst: (commands: readonly KeepAwakeCommand[]) => Effect.Effect<Option.Option<KeepAwakeRecord>, KeepAwakeFailed, KeepAwakeProcesses> = Effect.fnUntraced(function* (commands: readonly KeepAwakeCommand[]) {
  const command = Array.head(commands);

  if (Option.isNone(command)) {
    return Option.none<KeepAwakeRecord>();
  }

  const keepAwakeProcesses = yield* KeepAwakeProcesses;
  const started = yield* keepAwakeProcesses.start(command.value);

  if (Option.isNone(started)) {
    return yield* startFirst(Array.drop(commands, 1));
  }

  return Option.some<KeepAwakeRecord>({
    command: commandLineOf(command.value),
    pid: started.value.pid,
    started: started.value.started,
  });
});

/**
 * Records a started keep-awake process in the session's PID file, written atomically.
 */
const recordStarted = Effect.fnUntraced(function* (call: SessionCall, record: KeepAwakeRecord) {
  const sessionState = yield* SessionState;
  const text = yield* encodeKeepAwakeRecord(record);

  yield* sessionState.write(call, PID_FILE, text);
});

/**
 * Stops a started keep-awake process whose record was not written, so a process whose PID file write failed or was
 * interrupted is not left running with no record to release it.
 */
const stopUnrecorded = (pid: number) => {
  return () => {
    return Effect.ignore(
      KeepAwakeProcesses.use((keepAwakeProcesses) => {
        return keepAwakeProcesses.stop(pid);
      }),
    );
  };
};

/**
 * Starts the first installed of the commands and records it, as one acquire with its release: the start runs
 * uninterruptibly (short `sh` and `ps` calls), and a write of the record that fails or is interrupted, by the Policy's
 * timeout say, stops the process again.
 */
const startAndRecord = (call: SessionCall, commands: readonly KeepAwakeCommand[]) => {
  return Effect.uninterruptibleMask((restore) => {
    return Effect.flatMap(startFirst(commands), (started) => {
      return Option.match(started, {
        onNone: () => {
          return Effect.void;
        },
        onSome: (record) => {
          return restore(recordStarted(call, record)).pipe(Effect.onError(stopUnrecorded(record.pid)));
        },
      });
    });
  });
};

/**
 * Arms the session's keep-awake process: releases the one it holds, then starts the first installed of the given
 * commands and records it in the session's PID file, written atomically. A prompt therefore replaces the assertion
 * rather than stacking a second one. A machine without any of the commands is not held awake, and nothing is written;
 * a process whose record cannot be written is stopped again.
 */
export const armKeepAwake = Effect.fn('armKeepAwake')(function* (call: SessionCall, commands: readonly KeepAwakeCommand[]) {
  yield* releaseKeepAwake(call);
  yield* startAndRecord(call, commands);
});

/**
 * The commands a Policy with the given options tries: the configured one, else the defaults.
 */
const commandsOf = (options: KeepAwakeOptions): readonly KeepAwakeCommand[] => {
  return Option.match(Option.fromUndefinedOr(options.command), {
    onNone: Function.constant(DEFAULT_KEEP_AWAKE_COMMANDS),
    onSome: Array.of,
  });
};

/**
 * The events the keep-awake Policy runs for: the prompt that starts a turn and the stop that ends it.
 */
export const KEEP_AWAKE_EVENTS: Policy['events'] = ['Stop', 'UserPromptSubmit'];

/**
 * What the keep-awake Policy answers: it decides nothing itself, so every call is allowed and nothing is printed.
 */
export const allowEveryCall: Policy['run'] = Function.constant(Effect.succeed(DecisionSchema.cases.Allow.make({})));

/**
 * What the keep-awake Policy with the given options does once a call's Verdict is known: arms, releases or keeps the
 * keep-awake process of the call's session (`keepAwakeStep`).
 */
export const keepAwakeAfterVerdict = (options: KeepAwakeOptions) => {
  const commands = commandsOf(options);
  const rearm = Predicate.isUndefined(options.rearmOnStopBlock) || options.rearmOnStopBlock;

  return (input: HookInput, verdict: Verdict) => {
    return Match.value(keepAwakeStep(input.event, verdict, rearm)).pipe(
      Match.when('arm', () => {
        return armKeepAwake(input, commands);
      }),
      Match.when('release', () => {
        return releaseKeepAwake(input);
      }),
      Match.when('keep', () => {
        return Effect.void;
      }),
      Match.exhaustive,
    );
  };
};

/**
 * The keep-awake Policy (P20): holds the machine awake during an agent's turn. It decides nothing itself, so every
 * call is allowed and nothing is printed; once the other Policies have decided (`afterVerdict`), a prompt they let
 * through arms the session's keep-awake process (replacing the one it holds), and a stop releases it, or arms it again
 * when a stop check blocked the stop and `rearmOnStopBlock` is not `false`, since the turn then goes on. The decision
 * waits for every stop check, so a release never races a re-arm (`tooling/models/KeepAwake.tla`). It fails open: a
 * machine that cannot be held awake never blocks the agent.
 */
export const keepAwakePolicy = (options: KeepAwakeOptions): Policy<KeepAwakeProcesses | SessionState> => {
  return {
    afterVerdict: keepAwakeAfterVerdict(options),
    events: KEEP_AWAKE_EVENTS,
    failMode: 'open',
    id: PolicyIdSchema.make('keep-awake'),
    run: allowEveryCall,
    timeout: KEEP_AWAKE_TIMEOUT,
  };
};
