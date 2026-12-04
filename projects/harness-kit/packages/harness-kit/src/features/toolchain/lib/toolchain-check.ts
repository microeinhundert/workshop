import { Array, Effect, Function, Match, Option, Path, pipe, Predicate, Schema, String } from 'effect';

import { isConfigRelative } from '#src/features/config/lib/declared-path.ts';
import { variableSource } from '#src/features/config/lib/policy-override.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { sessionFolder } from '#src/features/project/api/repository-root.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { stateName } from '#src/features/session/model/state-name.ts';
import { findProgram, nearestPinFile, pinFileAt, searchPath, versionOutput } from '#src/features/toolchain/api/installed-tools.ts';
import { isBlocking, type RequiredTool, type ToolchainSettings, type ToolPin, type ValuePin, ValuePinSchema, type VersionCommand, versionCommands } from '#src/features/toolchain/model/toolchain-options.ts';
import { installedVersion, pinnedVersion, versionVerdict } from '#src/features/toolchain/model/version-pin.ts';
import { checkedRegExp, type RegExpText } from '#src/shared/model/regexp-text.ts';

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
 * The version in a pin file's text: the first group of the pin's `pattern` when it has one, else the first run of dotted
 * numbers; none when the pattern does not match or the text names no version.
 */
const versionIn = (text: string, pattern: Option.Option<RegExpText>) => {
  return Option.match(pattern, {
    onNone: () => {
      return pinnedVersion(text);
    },
    onSome: (written) => {
      return pipe(text, String.match(checkedRegExp(written)), Option.flatMap(Array.get(1)), Option.filter(Predicate.isString), Option.flatMap(pinnedVersion));
    },
  });
};

/**
 * The pin file of a pin: the file at the path relative to the configuration that names the pin when it starts with
 * `./` or `../` (and the configuration's folder is known), else the nearest of that name from the session's folder up
 * to the repository root; none when the file is missing.
 */
const pinFile = Effect.fnUntraced(function* (file: string, cwd: string, configFolder: Option.Option<string>) {
  const path = yield* Path.Path;
  const projectResolver = yield* ProjectResolver;
  const root = yield* projectResolver.repositoryRoot(Option.some(cwd));
  const session = yield* sessionFolder(Option.some(cwd));

  if (isConfigRelative(file) && Option.isSome(configFolder)) {
    return yield* pinFileAt(path.resolve(configFolder.value, file));
  }

  return yield* nearestPinFile(file, {
    root,
    session,
  });
});

/**
 * The version a pin expects: the configured `expect`, or the version in its pin file; none when the file is missing or
 * names no version.
 */
const expectedVersion = Effect.fnUntraced(function* (pin: ToolPin, check: PinCheck) {
  if (isValuePin(pin)) {
    return Option.map(pinnedVersion(pin.expect), (version): ExpectedVersion => {
      return {
        source: 'the harness configuration',
        version,
      };
    });
  }

  const found = yield* pinFile(pin.expectFromFile, check.cwd, check.configFolder);

  return Option.flatMap(found, ({ file, text }) => {
    return Option.map(versionIn(text, Option.fromUndefinedOr(pin.pattern)), (version): ExpectedVersion => {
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
  readonly configFolder: Option.Option<string>;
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
 * The version a version command prints: none when it exits with anything but 0 or prints none.
 */
const printedVersion = Effect.fnUntraced(function* (command: VersionCommand, pathValue: Option.Option<string>) {
  const output = yield* versionOutput(command, pathValue);

  return Option.flatMap(output, installedVersion);
});

/**
 * The version the first of the given version commands that exits 0 and prints one gives, the later ones left unrun;
 * none when no command does.
 */
const firstVersion = (commands: readonly VersionCommand[], pathValue: Option.Option<string>) => {
  return Effect.reduce(commands, Function.constant(Option.none<string>()), (found, command) => {
    if (Option.isSome(found)) {
      return Effect.succeed(found);
    }

    return printedVersion(command, pathValue);
  });
};

/**
 * A version command as a message names it.
 */
const namedCommand = (command: VersionCommand): string => {
  return `\`${Array.join(command, ' ')}\``;
};

/**
 * What an installed tool's version is compared with: the version its pin expects, and the version commands that are
 * installed, which read it.
 */
interface PinReading {
  readonly commands: readonly VersionCommand[];
  readonly expected: ExpectedVersion;
}

/**
 * Compares the version an installed tool prints with its pin: nothing when it matches, a note when a newer version of
 * the same major is accepted, a line when no command prints a version, the mismatch otherwise.
 */
const installedFinding = Effect.fnUntraced(function* (pin: ToolPin, check: PinCheck, reading: PinReading) {
  const { commands, expected } = reading;
  const installed = yield* firstVersion(commands, check.pathValue);

  if (Option.isNone(installed)) {
    return Option.some<PinFinding>({
      record: false,
      text: `${Array.join(Array.map(commands, namedCommand), ', ')} printed no version, so the ${pin.name} version check is skipped.`,
    });
  }

  return Match.value(versionVerdict(pin.match ?? 'exact', installed.value, expected.version)).pipe(
    Match.when('same', () => {
      return Option.none<PinFinding>();
    }),
    Match.when('newer', () => {
      return Option.some<PinFinding>({
        record: false,
        text: `${pin.name} ${installed.value} is installed and ${expected.source} pins ${pin.name} ${expected.version}: a newer version of the same major is accepted.`,
      });
    }),
    Match.when('different', () => {
      return Option.some<PinFinding>({
        record: isBlocking(pin) && !check.override,
        text: `${pin.name} ${installed.value} is installed, but ${expected.source} pins ${pin.name} ${expected.version}.${consequence(pin, check, expected.version)}`,
      });
    }),
    Match.exhaustive,
  );
});

/**
 * The version commands of a pin whose program is installed.
 */
const installedCommands = (pin: ToolPin, pathValue: Option.Option<string>) => {
  return Effect.filter(versionCommands(pin), (command) => {
    return Effect.map(findProgram(Array.headNonEmpty(command), pathValue), Option.isSome);
  });
};

/**
 * Compares a pinned tool's installed version with its pin: nothing when none of its version commands is installed or
 * nothing pins it.
 */
const pinFinding = Effect.fnUntraced(function* (pin: ToolPin, check: PinCheck) {
  const expected = yield* expectedVersion(pin, check);
  const commands = yield* installedCommands(pin, check.pathValue);

  if (Option.isNone(expected) || !Array.isReadonlyArrayNonEmpty(commands)) {
    return Option.none<PinFinding>();
  }

  return yield* installedFinding(pin, check, {
    commands,
    expected: expected.value,
  });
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
export const toolchainContexts = Effect.fn('toolchainContexts')(function* (input: HookInput, settings: ToolchainSettings, entry: ConstructedEntry) {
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
        configFolder: entry.configFolder,
        cwd: input.cwd,
        entryId: entry.id,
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
