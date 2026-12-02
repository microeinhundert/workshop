import { Array, Duration, Number, Option, pipe, Result, Schema } from 'effect';

import { GateRunInvalid } from '#src/features/gate/model/gate-failures.ts';
import { type GateName, GateNameSchema } from '#src/features/gate/model/gate.ts';

/**
 * A gate run as `gate run` asks for it: the gate's name, whether it runs alone in its repository, its time limit, which
 * covers waiting for the lock and running, its command, and the folder it runs in.
 */
export interface GateRequest {
  readonly command: readonly [string, ...string[]];
  readonly cwd: string;
  readonly exclusive: boolean;
  readonly name: GateName;
  readonly timeout: Duration.Duration;
}

/**
 * `gate run` as it was called: the name, `--exclusive`, `--timeout` and the command words after `--`.
 */
export interface GateCall {
  readonly command: readonly string[];
  readonly exclusive: boolean;
  readonly name: string;
  readonly timeout: Option.Option<string>;
}

/**
 * A gate run's time limit when `--timeout` gives none: an hour.
 */
const DEFAULT_TIMEOUT = Duration.hours(1);

/**
 * Reads a whole number of seconds above 0, written without a leading zero, as `--timeout` and `--for` take it.
 */
const decodeSeconds = Schema.decodeOption(Schema.String.check(Schema.isPattern(/^[1-9][0-9]*$/u)));

/**
 * Reads a gate's name.
 */
const decodeName = Schema.decodeOption(GateNameSchema);

/**
 * The seconds a flag's text gives; fails with `GateRunInvalid` naming the flag for any other text.
 */
export const requireSeconds = (flag: string, text: string) => {
  const seconds = pipe(decodeSeconds(text), Option.flatMap(Number.parse), Option.map(Duration.seconds));

  return Result.fromOption(seconds, () => {
    return GateRunInvalid.make({
      message: `harness-kit gate: ${flag} takes a whole number of seconds above 0 without a leading zero, not "${text}".`,
    });
  });
};

/**
 * The gate's name of a call; fails with `GateRunInvalid` for a name with other characters than a name allows.
 */
const requireName = (name: string) => {
  return Result.fromOption(decodeName(name), () => {
    return GateRunInvalid.make({
      message: `harness-kit gate: the name "${name}" may hold only letters, digits, ".", "_" and "-".`,
    });
  });
};

/**
 * The command of a call; fails with `GateRunInvalid` when it has no word.
 */
const requireCommand = (command: readonly string[]) => {
  if (Array.isReadonlyArrayNonEmpty(command)) {
    return Result.succeed(command);
  }

  return Result.fail(
    GateRunInvalid.make({
      message: 'harness-kit gate: give the command to run after the name and `--`, as in `harness-kit gate run test -- npm test`.',
    }),
  );
};

/**
 * The run a `gate run` call asks for in the given folder: an hour's time limit when `--timeout` gives none; fails with
 * `GateRunInvalid` for a bad name, time limit or a missing command.
 */
export const requireGateRequest = (call: GateCall, cwd: string) => {
  return Result.all({
    command: requireCommand(call.command),
    name: requireName(call.name),
    timeout: Option.match(call.timeout, {
      onNone: () => {
        return Result.succeed(DEFAULT_TIMEOUT);
      },
      onSome: (text) => {
        return requireSeconds('--timeout', text);
      },
    }),
  }).pipe(
    Result.map((checked): GateRequest => {
      return {
        command: checked.command,
        cwd,
        exclusive: call.exclusive,
        name: checked.name,
        timeout: checked.timeout,
      };
    }),
  );
};
