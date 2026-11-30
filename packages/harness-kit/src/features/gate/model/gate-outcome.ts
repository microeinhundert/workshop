import { LookupTable } from '@studio/effect-kit';
import { Array, Data, Function, Match, Option, pipe, Schema, String } from 'effect';

/**
 * How a gate run ended, as its one-line finish record says it:
 *
 * - `Exited`: the command exited with `code` (`exited N`).
 * - `Died`: a signal ended the command (`died (signal N)`).
 * - `Stopped`: the runner was stopped and stopped the command (`stopped (signal N)`).
 * - `TimedOut`: the time limit passed, while the command ran (`timeout`), which was then stopped, or while the run
 *   waited for the lock (`queued`, `timeout (queued)`).
 */
export type GateOutcome = Data.TaggedEnum<{
  readonly Died: {
    readonly signal: number;
  };
  readonly Exited: {
    readonly code: number;
  };
  readonly Stopped: {
    readonly signal: number;
  };
  readonly TimedOut: {
    readonly queued: boolean;
  };
}>;

/**
 * Builds and matches gate outcomes.
 */
export const GateOutcome = Data.taggedEnum<GateOutcome>();

/**
 * The exit code of a run that ran out of time, queued or running, as `timeout(1)` uses it.
 */
const TIMED_OUT = 124;

/**
 * What a signal adds to 128 in the exit code of a process it ended, as a shell reports it.
 */
const SIGNAL_BASE = 128;

/**
 * The finish record's line of an outcome.
 */
export const outcomeText: (outcome: GateOutcome) => string = GateOutcome.$match({
  Died: ({ signal }) => {
    return `died (signal ${signal})`;
  },
  Exited: ({ code }) => {
    return `exited ${code}`;
  },
  Stopped: ({ signal }) => {
    return `stopped (signal ${signal})`;
  },
  TimedOut: ({ queued }) => {
    if (queued) {
      return 'timeout (queued)';
    }

    return 'timeout';
  },
});

/**
 * The exit code of an outcome: the command's own for `exited N`, 128+N for `died` and `stopped (signal N)`, 124 for
 * both timeouts.
 */
export const outcomeExitCode: (outcome: GateOutcome) => number = GateOutcome.$match({
  Died: ({ signal }) => {
    return SIGNAL_BASE + signal;
  },
  Exited: ({ code }) => {
    return code;
  },
  Stopped: ({ signal }) => {
    return SIGNAL_BASE + signal;
  },
  TimedOut: Function.constant(TIMED_OUT),
});

/**
 * The outcome of a command whose shell exited with the given code: a code above 128 is a signal that ended the command,
 * as the shell reports it.
 */
export const outcomeOfExit = (code: number) => {
  if (code > SIGNAL_BASE) {
    return GateOutcome.Died({
      signal: code - SIGNAL_BASE,
    });
  }

  return GateOutcome.Exited({
    code,
  });
};

/**
 * The numbers of the signals that are the same on Linux and macOS, by the name Node reports.
 */
const SIGNALS = LookupTable.make({
  SIGABRT: 6,
  SIGALRM: 14,
  SIGFPE: 8,
  SIGHUP: 1,
  SIGILL: 4,
  SIGINT: 2,
  SIGKILL: 9,
  SIGPIPE: 13,
  SIGQUIT: 3,
  SIGSEGV: 11,
  SIGTERM: 15,
  SIGTRAP: 5,
});

/**
 * The number of a signal Node names; a signal whose number differs between platforms counts as `SIGKILL`, which cannot
 * be caught either.
 */
export const signalNumber = (name: string) => {
  return pipe(LookupTable.lookup(SIGNALS, name), Option.getOrElse(Function.constant(LookupTable.get(SIGNALS, 'SIGKILL'))));
};

/**
 * Reads an exit code or a signal number as a record writes it.
 */
const decodeNumber = Schema.decodeOption(Schema.FiniteFromString.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)));

/**
 * A record's line with a number: the pattern that reads it and the outcome of the number.
 */
interface NumberedLine {
  readonly make: (value: number) => GateOutcome;
  readonly pattern: RegExp;
}

/**
 * The lines with a number, by the pattern that reads it.
 */
const NUMBERED: readonly NumberedLine[] = [
  {
    make: (code) => {
      return GateOutcome.Exited({
        code,
      });
    },
    pattern: /^exited (?<number>\d+)$/u,
  },
  {
    make: (signal) => {
      return GateOutcome.Died({
        signal,
      });
    },
    pattern: /^died \(signal (?<number>\d+)\)$/u,
  },
  {
    make: (signal) => {
      return GateOutcome.Stopped({
        signal,
      });
    },
    pattern: /^stopped \(signal (?<number>\d+)\)$/u,
  },
];

/**
 * The outcome a line with a number names; none when no pattern reads it.
 */
const numberedOutcome = (line: string) => {
  return Option.firstSomeOf(
    Array.map(NUMBERED, (numbered) => {
      return pipe(
        line,
        String.match(numbered.pattern),
        Option.flatMapNullishOr((match) => {
          return match.groups?.number;
        }),
        Option.flatMap(decodeNumber),
        Option.map(numbered.make),
      );
    }),
  );
};

/**
 * The outcome a finish record holds; none for a record the kit did not write.
 */
export const outcomeOf = (record: string) => {
  return Match.value(String.trim(record)).pipe(
    Match.when(
      'timeout',
      Function.constant(
        Option.some(
          GateOutcome.TimedOut({
            queued: false,
          }),
        ),
      ),
    ),
    Match.when(
      'timeout (queued)',
      Function.constant(
        Option.some(
          GateOutcome.TimedOut({
            queued: true,
          }),
        ),
      ),
    ),
    Match.orElse(numberedOutcome),
  );
};
