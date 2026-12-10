// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Argument, Command, Flag } from 'effect/cli';

import { awaitGateCall } from '#src/features/gate/lib/gate-await.ts';
import { runGateCall } from '#src/features/gate/lib/gate-run.ts';

/**
 * `gate run NAME [--exclusive] [--timeout S] -- CMD…`: runs a gate's command and leaves its finish record.
 */
const runCommand = Command.make(
  'run',
  {
    exclusive: Flag.Boolean('exclusive').pipe(Flag.withDefault(false), Flag.withDescription('Wait until no other exclusive run of the repository root runs, and hold it while this one runs')),
    gate: Argument.String('name').pipe(Argument.withDescription("The gate's name: letters, digits, '.', '_' and '-'")),
    timeout: Flag.String('timeout').pipe(Flag.optional, Flag.withDescription('The time limit in seconds, waiting for the lock included; 3600 by default')),
    words: Argument.String('command').pipe(Argument.variadic(), Argument.withDescription('The command to run and its arguments, after `--`')),
  },
  ({ exclusive, gate, timeout, words }) => {
    return runGateCall({
      command: words,
      exclusive,
      name: gate,
      timeout,
    });
  },
).pipe(Command.withDescription('Run a gate under a time limit, alone in its repository with --exclusive, and write a one-line finish record; exits as the record says (N, 128+N, 124)'));

/**
 * `gate await RECORD [--for S]`: waits for a run another call started.
 */
const awaitCommand = Command.make(
  'await',
  {
    limit: Flag.String('for').pipe(Flag.optional, Flag.withDescription('How long to wait in seconds; 540 by default')),
    record: Argument.String('record').pipe(Argument.withDescription('The record path or run id a `gate run` printed')),
  },
  ({ limit, record }) => {
    return awaitGateCall(record, limit);
  },
).pipe(Command.withDescription('Wait for a gate run and exit as it did; 75 while it still runs, 125 when it ended without a record'));

/**
 * `gate`: runs one gate.
 */
export const gateCommand = Command.make('gate').pipe(Command.withDescription('Run a gate and await its outcome'), Command.withSubcommands([runCommand, awaitCommand]));
