import { Array, type Duration, Option, pipe, Result, Schema } from 'effect';

import { sessionStartDeadline } from '#src/features/session/model/session-start-deadline.ts';
import { VersionMatchSchema } from '#src/features/toolchain/model/version-pin.ts';

/**
 * A tool the session needs on `PATH`: its program `name` and the `hint` that installs it.
 */
export const RequiredToolSchema = Schema.Struct({
  hint: Schema.optionalKey(Schema.NonEmptyString),
  name: Schema.NonEmptyString,
});

/**
 * A tool the session needs on `PATH`.
 */
export type RequiredTool = typeof RequiredToolSchema.Type;

/**
 * The fields every pinned tool has, whichever way it names its expected version.
 */
const PIN_FIELDS = {
  blocking: Schema.optionalKey(Schema.Boolean),
  hint: Schema.optionalKey(Schema.NonEmptyString),
  match: Schema.optionalKey(VersionMatchSchema),
  name: Schema.NonEmptyString,
  versionCommand: Schema.NonEmptyArray(Schema.NonEmptyString),
};

/**
 * What a pin that names its expected version in both ways, or in neither, is refused with.
 */
const EXACTLY_ONE_VERSION = 'a pin names the version it expects with exactly one of expect and expectFromFile';

/**
 * The field of one way to name the expected version, which a pin names in the other way: refused when present.
 */
const ABSENT_OTHER_WAY = Schema.optionalKey(
  Schema.Never.annotate({
    message: EXACTLY_ONE_VERSION,
  }),
);

/**
 * A pinned tool whose expected version the configuration writes: `expect` (`"1.4.8"`), and no `expectFromFile`.
 */
export const ValuePinSchema = Schema.Struct({
  ...PIN_FIELDS,
  expect: Schema.String.check(Schema.isPattern(/\d/u)).pipe(
    Schema.annotateKey({
      messageMissingKey: EXACTLY_ONE_VERSION,
    }),
  ),
  expectFromFile: ABSENT_OTHER_WAY,
});

/**
 * A pinned tool whose expected version the configuration writes.
 */
export type ValuePin = typeof ValuePinSchema.Type;

/**
 * A pinned tool whose expected version a file in the repository holds: `expectFromFile` (`".nvmrc"`), and no `expect`.
 */
export const FilePinSchema = Schema.Struct({
  ...PIN_FIELDS,
  expect: ABSENT_OTHER_WAY,
  expectFromFile: Schema.NonEmptyString.pipe(
    Schema.annotateKey({
      messageMissingKey: EXACTLY_ONE_VERSION,
    }),
  ),
});

/**
 * A pinned tool: its `name` (which names its record and its messages), the `versionCommand` that prints its installed
 * version (`["node", "-v"]`, run without a shell), the version it must have, exactly one of `expect` or the file that
 * pins it, `expectFromFile` (read from the session's folder up to the repository root), how they are compared
 * (`match`, `exact` by default), whether a mismatch refuses the session's prompts (`blocking`, true by default) and the
 * `hint` that fixes a mismatch.
 */
export const ToolPinSchema = Schema.Union([ValuePinSchema, FilePinSchema]);

/**
 * A pinned tool.
 */
export type ToolPin = typeof ToolPinSchema.Type;

/**
 * The options of the toolchain Policy, as a configuration writes them; each is optional:
 *
 * - `required`: the tools the session needs on `PATH`, each named with its hint when missing.
 * - `pins`: the tools whose version is compared with a pin at each session start.
 * - `overrideEnv`: the variable that, set at the session's start to anything but nothing or `0`, lets prompts through
 *   a mismatch (default `HARNESS_ALLOW_ENV_SKEW`).
 * - `deadlineMillis`: how long the session-start check may take before it says why it could not finish (default 6000).
 */
export const ToolchainOptionsSchema = Schema.Struct({
  deadlineMillis: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThan(0)).annotate({
      description: 'How long the session-start check may take, in milliseconds, before it says why it could not finish (6000 when absent).',
    }),
  ),
  overrideEnv: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The variable that, set at the session's start to anything but nothing or `0`, lets prompts through a mismatch; `HARNESS_ALLOW_ENV_SKEW` when absent.",
    }),
  ),
  pins: ToolPinSchema.pipe(Schema.Array)
    .annotate({
      description: 'The tools whose version is compared with a pin at each session start, each `{ name, versionCommand, expect or expectFromFile, match?, blocking?, hint? }`.',
    })
    .pipe(Schema.optionalKey),
  required: RequiredToolSchema.pipe(Schema.Array)
    .annotate({
      description: 'The tools the session needs on `PATH`, each `{ name, hint }`, named with its hint when missing.',
    })
    .pipe(Schema.optionalKey),
});

/**
 * The options of the toolchain Policy.
 */
export type ToolchainOptions = typeof ToolchainOptionsSchema.Type;

/**
 * The toolchain options with their defaults filled in.
 */
export interface ToolchainSettings {
  readonly deadline: Duration.Duration;
  readonly overrideEnv: string;
  readonly pins: readonly ToolPin[];
  readonly required: readonly RequiredTool[];
}

/**
 * The variable that lets prompts through a mismatch when the options name none.
 */
const DEFAULT_OVERRIDE_ENV = 'HARNESS_ALLOW_ENV_SKEW';

/**
 * The settings for the given options, defaults filled in.
 */
export const toolchainSettings = (options: ToolchainOptions): ToolchainSettings => {
  return {
    deadline: sessionStartDeadline(Option.fromUndefinedOr(options.deadlineMillis)),
    overrideEnv: options.overrideEnv ?? DEFAULT_OVERRIDE_ENV,
    pins: options.pins ?? [],
    required: options.required ?? [],
  };
};

/**
 * Whether a mismatch of the pin refuses the session's prompts.
 */
export const isBlocking = (pin: ToolPin): boolean => {
  return pin.blocking ?? true;
};

/**
 * Tells two pins written the same way apart from pins written differently.
 */
const samePin = Schema.toEquivalence(ToolPinSchema);

/**
 * A pin without its `blocking`, which {@link keptPinLoosening} compares on its own, so a pin that only starts
 * blocking, or writes the default out, is not changed.
 */
const withoutBlocking = (pin: ToolPin): ToolPin => {
  const { blocking: _blocking, ...rest } = pin;

  return rest;
};

/**
 * How a local pin loosens the central pin of the same name it overrides: no longer blocking, or changed in a way that
 * cannot be compared.
 */
const keptPinLoosening = (central: ToolPin, local: ToolPin): Option.Option<string> => {
  if (isBlocking(central) && !isBlocking(local)) {
    return Option.some(`stops the pin of ${central.name} refusing prompts`);
  }

  if (samePin(withoutBlocking(local), withoutBlocking(central))) {
    return Option.none();
  }

  return Option.some(`changes the pin of ${central.name}; keep it as the extended configuration has it`);
};

/**
 * How the local pins loosen a central pin: dropped, no longer blocking, or changed.
 */
const pinLoosening = (local: readonly ToolPin[]) => {
  return (central: ToolPin): Option.Option<string> => {
    const found = Array.findFirst(local, (pin) => {
      return pin.name === central.name;
    });

    return Option.match(found, {
      onNone: () => {
        return Option.some(`drops the pin of ${central.name}`);
      },
      onSome: (pin) => {
        return keptPinLoosening(central, pin);
      },
    });
  };
};

/**
 * Each way the local options loosen the central ones: a pin or required tool dropped, a pin that no longer blocks or is
 * changed, another override variable.
 */
export const toolchainLoosenings = (central: ToolchainOptions, local: ToolchainOptions): readonly string[] => {
  const centralSettings = toolchainSettings(central);
  const localSettings = toolchainSettings(local);

  const droppedTools = Array.filterMap(centralSettings.required, (tool) => {
    const kept = Array.some(localSettings.required, (localTool) => {
      return localTool.name === tool.name;
    });

    if (kept) {
      return Result.failVoid;
    }

    return Result.succeed(`drops the required tool ${tool.name}`);
  });

  const override = pipe(
    Option.some(`changes the override variable from ${centralSettings.overrideEnv} to ${localSettings.overrideEnv}`),
    Option.filter(() => {
      return centralSettings.overrideEnv !== localSettings.overrideEnv;
    }),
  );

  return [...droppedTools, ...Array.getSomes(Array.map(centralSettings.pins, pinLoosening(localSettings.pins))), ...Option.toArray(override)];
};
