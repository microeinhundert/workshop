// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Effect, Schema } from 'effect';

import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

/**
 * How long the keep-awake Policy's work after a Verdict may take: a release (`ps`,
 * then `kill` and up to a second for the process to end), a start and a write.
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
 * The options of the keep-awake Policy, as a configuration writes them. Each option's meaning
 * and default are on the option itself, its `description` annotation and decoding default,
 * which the reference (`optionsReference`) and the docs site's option tables render.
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
  rearmOnStopBlock: Schema.Boolean.annotate({
    description: 'Whether a stop that a stop check blocks keeps the machine awake for the turn that goes on; `false` releases it at every stop.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
});

/**
 * The options of the keep-awake Policy.
 */
export type KeepAwakeOptions = typeof KeepAwakeOptionsSchema.Type;
