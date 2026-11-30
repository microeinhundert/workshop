import { Array, Effect, Function, Option, pipe, Predicate } from 'effect';

import { variableSource } from '#src/features/config/lib/policy-override.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { sessionFolder } from '#src/features/project/api/repository-root.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { stateName } from '#src/features/session/model/state-name.ts';
import { findProgram, nearestPinFile, searchPath, versionOutput } from '#src/features/toolchain/api/installed-tools.ts';
import { isBlocking, type RequiredTool, type ToolchainSettings, type ToolPin } from '#src/features/toolchain/model/toolchain-options.ts';
import { installedVersion, pinnedVersion, versionMatches } from '#src/features/toolchain/model/version-pin.ts';

/**
 * The session state entry that records a pin's mismatch, which refuses the session's prompts while it stands.
 */
export const skewRecordName = (pin: ToolPin): string => {
  return `toolchain/${stateName(pin.name)}`;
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
 * The version a pin expects: the configured `expect`, or the nearest pin file from the session's folder up to the
 * repository root; none when the file is missing or names no version.
 */
const expectedVersion = Effect.fnUntraced(function* (pin: ToolPin, cwd: string) {
  const projectResolver = yield* ProjectResolver;
  const root = yield* projectResolver.repositoryRoot(Option.some(cwd));
  const session = yield* sessionFolder(Option.some(cwd));

  if (Predicate.isUndefined(pin.expectFromFile)) {
    return Option.map(pinnedVersion(pin.expect ?? ''), (version): ExpectedVersion => {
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
  readonly override: boolean;
  readonly pathValue: Option.Option<string>;
  readonly settings: ToolchainSettings;
}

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

  return ` This session refuses every prompt: ${pin.hint ?? `install ${pin.name} ${expected}`}, then start a new session.`;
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
  yield* sessionState.remove(input, skewRecordName(pin));
  const finding = yield* pinFinding(pin, check);

  const recorded = Option.filter(finding, ({ record }) => {
    return record;
  });

  if (Option.isSome(recorded)) {
    yield* sessionState.write(input, skewRecordName(pin), recorded.value.text);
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
export const toolchainContexts = Effect.fn('toolchainContexts')(function* (input: HookInput, settings: ToolchainSettings) {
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
export const standingSkews = Effect.fn('standingSkews')(function* (input: HookInput, settings: ToolchainSettings) {
  const sessionState = yield* SessionState;

  const records = yield* Effect.forEach(
    Array.filter(settings.pins, isBlocking),
    (pin) => {
      return sessionState.read(input, skewRecordName(pin));
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(records);
});
