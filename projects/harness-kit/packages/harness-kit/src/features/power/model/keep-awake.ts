// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Duration, Function, Match, Option, pipe, Schema, String } from 'effect';

import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Verdict } from '#src/features/hook/model/verdict.ts';
import { PidSchema } from '#src/shared/model/pid.ts';

/**
 * How long the keep-awake Policy's work after a Verdict may take: a release (`ps`, then `kill` and up to a second for
 * the process to end), a start and a write.
 */
export const KEEP_AWAKE_TIMEOUT = Duration.seconds(5);

/**
 * The events the keep-awake Policy runs for: the prompt that starts a turn and the stop that ends it.
 */
export const KEEP_AWAKE_EVENTS: readonly HookEvent[] = ['Stop', 'UserPromptSubmit'];

/**
 * A command that holds the machine awake while it runs, as its program and arguments; it should end by itself, so a
 * process the kit loses track of does not hold the machine awake for good.
 */
export type KeepAwakeCommand = readonly [string, ...string[]];

/**
 * The commands the kit tries in turn when the configuration names none, each capped at an hour: macOS's `caffeinate`
 * (idle sleep only), then `systemd-inhibit` on Linux. A machine with neither is not held awake.
 */
export const DEFAULT_KEEP_AWAKE_COMMANDS: readonly [KeepAwakeCommand, ...KeepAwakeCommand[]] = [
  ['caffeinate', '-i', '-t', '3600'],
  ['systemd-inhibit', '--what=idle', '--who=harness-kit', '--why=An agent turn is running', 'sleep', '3600'],
];

/**
 * The options of the keep-awake Policy, as a configuration writes them. Each option's meaning and default are on the
 * option itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the
 * docs site's option tables render.
 */
export const KeepAwakeOptionsSchema = Schema.Struct({
  command: Schema.String.annotate({
    examples: ['caffeinate'],
  })
    .pipe(Schema.NonEmptyArray)
    .annotate({
      description: 'The keep-awake command, its program and arguments; when absent, the first the machine has of `caffeinate -i -t 3600` and `systemd-inhibit --what=idle … sleep 3600`.',
    })
    .pipe(Schema.optionalKey),
  rearmOnStopBlock: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'Whether a stop that a stop check blocks keeps the machine awake for the turn that goes on (`true` when absent); `false` releases it at every stop.',
    }),
  ),
});

/**
 * The options of the keep-awake Policy.
 */
export type KeepAwakeOptions = typeof KeepAwakeOptionsSchema.Type;

/**
 * What a session's PID file holds about the keep-awake process the kit started for it: its `pid`, the time the
 * operating system started it (`started`, as `ps -o lstart=` prints it), which tells it apart from a later process
 * given the same PID, and its `command` line.
 */
export const KeepAwakeRecordSchema = Schema.Struct({
  command: Schema.String,
  pid: PidSchema,
  started: Schema.String,
});

/**
 * A keep-awake process the kit started.
 */
export type KeepAwakeRecord = typeof KeepAwakeRecordSchema.Type;

/**
 * Reads a PID file's text.
 */
export const decodeKeepAwakeRecord = Schema.decodeEffect(Schema.fromJsonString(KeepAwakeRecordSchema));

/**
 * Writes a PID file's text.
 */
export const encodeKeepAwakeRecord = Schema.encodeEffect(Schema.fromJsonString(KeepAwakeRecordSchema));

/**
 * What the operating system shows of a running process: its start time and its command line.
 */
export interface ProcessInfo {
  readonly commandLine: string;
  readonly started: string;
}

/**
 * The command line a keep-awake command shows while it runs: its words joined by spaces.
 */
export const commandLineOf = (command: KeepAwakeCommand) => {
  return Array.join(command, ' ');
};

/**
 * Whether a running process is the keep-awake process of the record: it started at the recorded time and runs the
 * recorded command, or is still on its way to it behind `nohup`. A process given the PID later started at another
 * time, so release never kills it, nor another session's keep-awake process that got the PID.
 */
export const isRecordedProcess = (record: KeepAwakeRecord, info: ProcessInfo) => {
  const runsCommand = pipe(` ${info.commandLine}`, String.endsWith(` ${record.command}`));
  const sameStart = info.started === record.started;

  return runsCommand && sameStart;
};

/**
 * What the keep-awake Policy does once every Policy of a call has decided: `arm` (release the session's keep-awake
 * process and start a new one), `release` it, or `keep` things as they are.
 */
export type KeepAwakeStep = 'arm' | 'keep' | 'release';

/**
 * Whether a Verdict refuses a prompt: Claude Code refuses it on a deny, a block-stop or a question.
 */
const refusesPrompt = (verdict: Verdict) => {
  return Array.some([verdict.denial, verdict.stopBlock, verdict.question], Option.isSome);
};

/**
 * The keep-awake step for a call of the given event and its Verdict: a prompt that is let through arms (a refused one
 * starts no turn, so it keeps); a stop releases, or arms again when a stop check blocked it and `rearm` is set, since
 * the turn then goes on; any other event keeps.
 */
export const keepAwakeStep = (event: HookEvent, verdict: Verdict, rearm: boolean): KeepAwakeStep => {
  return Match.value(event).pipe(
    Match.withReturnType<KeepAwakeStep>(),
    Match.when('UserPromptSubmit', () => {
      if (refusesPrompt(verdict)) {
        return 'keep';
      }

      return 'arm';
    }),
    Match.when('Stop', () => {
      if (rearm && Option.isSome(verdict.stopBlock)) {
        return 'arm';
      }

      return 'release';
    }),
    Match.whenOr('PostToolUse', 'PreToolUse', 'SessionStart', 'SubagentStop', Function.constant('keep')),
    Match.exhaustive,
  );
};
