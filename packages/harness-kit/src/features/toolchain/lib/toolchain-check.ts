import { Array, Effect, Function, Option, pipe, type Predicate, Schema, String } from 'effect';

import { variableSource } from '#src/features/config/lib/policy-override.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { sessionFolder } from '#src/features/project/api/repository-root.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { stateName } from '#src/features/session/model/state-name.ts';
import { findProgram, nearestPinFile, searchPath, versionOutput } from '#src/features/toolchain/api/installed-tools.ts';
import { isBlocking, type RequiredTool, type ToolchainSettings, type ToolPin, type ValuePin, ValuePinSchema } from '#src/features/toolchain/model/toolchain-options.ts';
import { installedVersion, pinnedVersion, versionMatches } from '#src/features/toolchain/model/version-pin.ts';

/**
 * The session state entry that records a pin's mismatch, which refuses the session's prompts while it stands: named by
 * the entry and the tool (`toolchain/<entry id>.<tool>`, each made safe with `stateName`, which never keeps a `.`), so
 * two entries that pin the same tool keep records of their own.
 */
export const skewRecordName = (entryId: PolicyId, pin: ToolPin): string => {
  return `toolchain/${stateName(entryId)}.${stateName(pin.name)}`;
};

/**
 * Whether the override variable is set at the session's start, so a mismatch lets prompts through.
 */
export const overrideIsOn = (settings: ToolchainSettings): Effect.Effect<boolean> => {
  return Effect.map(variableSource(settings.overrideEnv), Option.isSome);
};

/**
 * The context naming a required tool that is not installed, with its hint; none when it is installed.
 */
const missingTool = Effect.fnUntraced(function* (tool: RequiredTool, pathValue: Option.Option<string>) {
  const found = yield* findProgram(tool.name, pathValue);

  if (Option.isSome(found)) {
    return Option.none<string>();
  }

  const hint = Option.match(Option.fromUndefinedOr(tool.hint), {
    onNone: Function.constant(''),
    onSome: (text) => {
      return ` Install it: ${text}`;
    },
  });

  return Option.some(`\`${tool.name}\` is not installed: no program of that name is on PATH.${hint}`);
});

/**
 * The version a pin expects and what names it in messages.
 */
interface ExpectedVersion {
  readonly source: string;
  readonly version: string;
}

/**
 * Whether a pin's expected version is written in the configuration rather than read from a file.
 */
const isValuePin: Predicate.Refinement<ToolPin, ValuePin> = Schema.is(ValuePinSchema);

/**
 * The version a pin expects: the configured `expect`, or the nearest pin file from the session's folder up to the
 * repository root; none when the file is missing or names no version.
 */
const expectedVersion = Effect.fnUntraced(function* (pin: ToolPin, cwd: string) {
  const projectResolver = yield* ProjectResolver;
  const root = yield* projectResolver.repositoryRoot(Option.some(cwd));
  const session = yield* sessionFolder(Option.some(cwd));

  if (isValuePin(pin)) {
    return Option.map(pinnedVersion(pin.expect), (version): ExpectedVersion => {
      return {
        source: 'the harness configuration',
        version,
      };
    });
  }

  const found = yield* nearestPinFile(pin.expectFromFile, {
    root,
    session,
  });

  return Option.flatMap(found, ({ file, text }) => {
    return Option.map(pinnedVersion(text), (version): ExpectedVersion => {
      return {
        source: file,
        version,
      };
    });
  });
});

/**
 * What a pin is checked with: the session's folder, whether the override is on, the `PATH` and the settings.
 */
interface PinCheck {
  readonly cwd: string;
  readonly entryId: PolicyId;
  readonly override: boolean;
  readonly pathValue: Option.Option<string>;
  readonly settings: ToolchainSettings;
}

/**
 * A hint without the full stop it may end in, since the sentence it goes into goes on after it.
 */
const withoutFullStop: (hint: string) => string = String.replace(/\.$/u, '');

/**
 * What a pin's mismatch says after naming it: that the session refuses its prompts, that the override lets them
 * through, or only the hint of a pin that does not block.
 */
const consequence = (pin: ToolPin, check: PinCheck, expected: string): string => {
  if (!isBlocking(pin)) {
    return pipe(
      Option.fromUndefinedOr(pin.hint),
      Option.map((hint) => {
        return ` ${hint}`;
      }),
      Option.getOrElse(Function.constant('')),
    );
  }

  if (check.override) {
    return ` ${check.settings.overrideEnv} is set, so prompts go on.`;
  }

  const remedy = pipe(
    Option.fromUndefinedOr(pin.hint),
    Option.map(withoutFullStop),
    Option.getOrElse(() => {
      return `install ${pin.name} ${expected}`;
    }),
  );

  return ` This session refuses every prompt: ${remedy}, then start a new session.`;
};

/**
 * A pin's finding: the context it adds, and whether it records a mismatch that refuses the session's prompts.
 */
interface PinFinding {
  readonly record: boolean;
  readonly text: string;
}

/**
 * Compares the version an installed tool prints with its pin: nothing when it matches, a line when it prints no
 * version, the mismatch otherwise.
 */
const installedFinding = Effect.fnUntraced(function* (pin: ToolPin, check: PinCheck, expected: ExpectedVersion) {
  const output = yield* versionOutput(pin.versionCommand, check.pathValue);
  const installed = installedVersion(output);

  if (Option.isNone(installed)) {
    return Option.some<PinFinding>({
      record: false,
      text: `\`${Array.join(pin.versionCommand, ' ')}\` printed no version, so the ${pin.name} version check is skipped.`,
    });
  }

  if (versionMatches(pin.match ?? 'exact', installed.value, expected.version)) {
    return Option.none<PinFinding>();
  }

  return Option.some<PinFinding>({
    record: isBlocking(pin) && !check.override,
    text: `${pin.name} ${installed.value} is installed, but ${expected.source} pins ${pin.name} ${expected.version}.${consequence(pin, check, expected.version)}`,
  });
});

/**
 * Compares a pinned tool's installed version with its pin: nothing when the tool is not installed or nothing pins it.
 */
const pinFinding = Effect.fnUntraced(function* (pin: ToolPin, check: PinCheck) {
  const expected = yield* expectedVersion(pin, check.cwd);
  const program = yield* findProgram(Array.headNonEmpty(pin.versionCommand), check.pathValue);

  if (Option.isNone(expected) || Option.isNone(program)) {
    return Option.none<PinFinding>();
  }

  return yield* installedFinding(pin, check, expected.value);
});

/**
 * Checks one pin at a session start: clears its record first, so a session started again on the pinned version is let
 * through, then records a mismatch that refuses prompts; the context it adds, if any.
 */
const checkPin = Effect.fnUntraced(function* (input: HookInput, pin: ToolPin, check: PinCheck) {
  const sessionState = yield* SessionState;
  yield* sessionState.remove(input, skewRecordName(check.entryId, pin));
  const finding = yield* pinFinding(pin, check);

  const recorded = Option.filter(finding, ({ record }) => {
    return record;
  });

  if (Option.isSome(recorded)) {
    yield* sessionState.write(input, skewRecordName(check.entryId, pin), recorded.value.text);
  }

  return Option.map(finding, ({ text }) => {
    return text;
  });
});

/**
 * The contexts of the toolchain check at a session start: each missing required tool with its hint, each pinned tool
 * on another version than its pin (recorded, so the session's prompts are refused, unless the override is on or the
 * pin does not block) and each version command that printed no version.
 */
export const toolchainContexts = Effect.fn('toolchainContexts')(function* (input: HookInput, settings: ToolchainSettings, entryId: PolicyId) {
  const pathValue = yield* searchPath;
  const override = yield* overrideIsOn(settings);

  const missing = yield* Effect.forEach(
    settings.required,
    (tool) => {
      return missingTool(tool, pathValue);
    },
    {
      concurrency: 1,
    },
  );

  const pins = yield* Effect.forEach(
    settings.pins,
    (pin) => {
      return checkPin(input, pin, {
        cwd: input.cwd,
        entryId,
        override,
        pathValue,
        settings,
      });
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes([...missing, ...pins]);
});

/**
 * The records of the session's pins that refuse its prompts, as their texts.
 */
export const standingSkews = Effect.fn('standingSkews')(function* (input: HookInput, settings: ToolchainSettings, entryId: PolicyId) {
  const sessionState = yield* SessionState;

  const records = yield* Effect.forEach(
    Array.filter(settings.pins, isBlocking),
    (pin) => {
      return sessionState.read(input, skewRecordName(entryId, pin));
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(records);
});
