import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Duration, Function, Number, Option, Order, pipe, Predicate, Record, Result, Schema, String } from 'effect';

import { type HookEvent, HookEventSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';
import { installCheckStep } from '#src/features/settings/model/install-record.ts';
import { missingBinStep, missingRuntimeStep, NOT_BUILT } from '#src/features/settings/model/missing-bin.ts';
import { unguardedTools } from '#src/features/settings/model/unguarded-tools.ts';
import { toolMatcherPattern } from '#src/shared/model/tool-matcher.ts';

/**
 * One hook handler of Claude Code's settings: a `command` handler runs a shell command.
 */
const HookHandlerSchema = Schema.StructWithRest(
  Schema.Struct({
    command: Schema.optionalKey(Schema.String),
    type: Schema.String,
  }),
  [Schema.JsonObject],
);

/**
 * One entry of an event in Claude Code's settings: the handlers it runs, for the tools its `matcher` names (every tool
 * without one).
 */
const HookGroupSchema = Schema.StructWithRest(
  Schema.Struct({
    hooks: Schema.Array(HookHandlerSchema),
    matcher: Schema.optionalKey(Schema.String),
  }),
  [Schema.JsonObject],
);

/**
 * One entry of an event.
 */
type HookGroup = typeof HookGroupSchema.Type;

/**
 * The entries of each event.
 */
type HookGroups = typeof SettingsFileSchema.Type.hooks;

/**
 * A settings file that holds hook entries, `.claude/settings.json` or a plugin's `hooks/hooks.json`: the entries of
 * each event under `hooks`, beside any other field, which is kept as it is.
 */
export const SettingsFileSchema = Schema.StructWithRest(
  Schema.Struct({
    hooks: Schema.optionalKey(Schema.Record(Schema.String, Schema.Array(HookGroupSchema))),
  }),
  [Schema.JsonObject],
);

/**
 * A settings file's content.
 */
export type SettingsFile = typeof SettingsFileSchema.Type;

/**
 * The kit's bundled bin as the hook entries name it: its path, and whether that path is absolute (`settings sync`
 * tells, with `Path.isAbsolute`) or relative to the folder the settings belong to.
 */
export interface HookBin {
  readonly absolute: boolean;
  readonly path: string;
}

/**
 * Where the hook entries of a settings file find the kit.
 */
export interface HookTarget {
  /**
   * The kit's bundled bin: as the project's package manager lays out the installed package, or as the configuration's
   * `hookBin` names it.
   */
  readonly bin: HookBin;
  /**
   * Whether a session start compares the install's record with the lockfile before the kit runs, and stops there with
   * the repair when they differ (npm's `node_modules/.package-lock.json`; a project's settings only).
   */
  readonly checksInstall: boolean;
  /**
   * The configuration to pass with `--config`, relative to the folder the settings belong to, when the hook cannot find
   * it on its own.
   */
  readonly config: Option.Option<string>;
  /**
   * The project's install command, which a hook names when the kit is not built.
   */
  readonly install: string;
  /**
   * The folder the install command installs when that is not the folder the session works in (a plugin's, where a
   * plugin's kit is installed).
   */
  readonly installFolder: Option.Option<string>;
  /**
   * The variable that names the folder the settings belong to.
   */
  readonly root: string;
  /**
   * The option of the install command that names the folder to install (`--prefix`), so the install a hook names
   * works from any folder.
   */
  readonly rootOption: string;
  readonly runtime: string;
}

/**
 * The Node program the hook entries run when the configuration's `hookRuntime` names none: `node` from the `PATH`,
 * written bare and without a test that it exists.
 */
export const DEFAULT_RUNTIME = 'node';

/**
 * The install command a hook names when nothing tells the project's own: npm's.
 */
export const DEFAULT_INSTALL = 'npm ci';

/**
 * The option of npm's install that names the folder to install, which a hook names when nothing tells the project's
 * own.
 */
export const DEFAULT_ROOT_OPTION = '--prefix';

/**
 * Where the kit's package is installed below a folder when nothing tells otherwise: in its `node_modules`.
 */
export const KIT_PACKAGE = 'node_modules/@microeinhundert/harness-kit';

/**
 * The kit's bundled bin, relative to its package.
 */
export const KIT_BIN = 'dist/cli.mjs';

/**
 * The kit's bundled bin below a folder when nothing tells otherwise: in the package of its `node_modules`.
 */
export const DEFAULT_BIN: HookBin = {
  absolute: false,
  path: `${KIT_PACKAGE}/${KIT_BIN}`,
};

/**
 * The hook entries of a project's `.claude/settings.json`, whose hooks find the configuration at the project root.
 */
export const PROJECT_TARGET: HookTarget = {
  bin: DEFAULT_BIN,
  checksInstall: true,
  config: Option.none(),
  install: DEFAULT_INSTALL,
  installFolder: Option.none(),
  root: '$CLAUDE_PROJECT_DIR',
  rootOption: DEFAULT_ROOT_OPTION,
  runtime: DEFAULT_RUNTIME,
};

/**
 * The hook entries of a plugin's `hooks/hooks.json`, which pass the plugin's configuration, at the given path relative
 * to the plugin's root.
 */
export const pluginTarget = (config: string): HookTarget => {
  return {
    bin: DEFAULT_BIN,
    checksInstall: false,
    config: Option.some(config),
    install: DEFAULT_INSTALL,
    installFolder: Option.some(`\${CLAUDE_PLUGIN_ROOT}`),
    root: `\${CLAUDE_PLUGIN_ROOT}`,
    rootOption: DEFAULT_ROOT_OPTION,
    runtime: DEFAULT_RUNTIME,
  };
};

/**
 * What tells a handler the kit wrote from every other: its command runs the kit's installed bundled bin, or holds the
 * note for a bin that is not built, as every entry written for a bin the configuration names (`hookBin`) does.
 */
const OWN_MARKERS = ['harness-kit/dist/cli.mjs', NOT_BUILT];

/**
 * The Node options a hook runs the bin with. `--min-semi-space-size=16` starts V8's young generation at 16 MB, so the
 * few megabytes a warm hook allocates while it loads the bundle need no garbage collection (about six scavenges
 * otherwise); a V8 option set from inside the process comes too late for the heap. `tests/app/cli.startup.test.ts` runs
 * the bin with the same options.
 */
export const HOOK_NODE_OPTIONS = ['--min-semi-space-size=16'];

/**
 * The kit's folder as the hook entries name its bin (`node_modules/@microeinhundert/harness-kit` for
 * `node_modules/@microeinhundert/harness-kit/dist/cli.mjs`), which a build of the kit may name with `--prefix`; empty
 * for a bin outside a `dist/` of the kit.
 */
const kitFolder = (bin: HookBin) => {
  const suffix = `/${KIT_BIN}`;

  if (!pipe(bin.path, String.endsWith(suffix))) {
    return '';
  }

  return pipe(bin.path, String.slice(0, -suffix.length));
};

/**
 * The command a hook entry runs for the given event: at a session start of an npm project, first the check of the
 * install against the lockfile ({@link installCheckStep}); then the bundled bin, at its path below the settings' folder
 * (or its absolute path), with {@link HOOK_NODE_OPTIONS}, which fails closed (`|| exit 2`) when it cannot even start;
 * when the bin is missing, {@link missingBinStep}, which lets the calls of the `unguarded` tools through (see
 * {@link unguardedTools}). `settings check` reads an entry written in any other form, such as one without the options,
 * as one that differs.
 */
export const hookCommand = (target: HookTarget, event: HookEvent, unguarded: readonly string[] = []) => {
  const config = Option.match(target.config, {
    onNone: Function.constant(''),
    onSome: (file) => {
      return ` --config "${target.root}/${file}"`;
    },
  });

  const bin = target.bin.absolute ? `"${target.bin.path}"` : `"${target.root}/${target.bin.path}"`;
  const isDefaultRuntime = target.runtime === DEFAULT_RUNTIME;
  const runtime = isDefaultRuntime ? DEFAULT_RUNTIME : `"${target.runtime}"`;

  const runtimeTest = isDefaultRuntime ? '' : `[ -x ${runtime} ] || ${missingRuntimeStep(event, target)}; `;

  return `${runtimeTest}${installCheckStep(event, runtime, target)}[ -f ${bin} ] || ${missingBinStep(event, {
    ...target,
    folder: kitFolder(target.bin),
    runtime,
    unguarded,
  })}; ${runtime} ${pipe(HOOK_NODE_OPTIONS, Array.join(' '))} ${bin} hook ${event}${config} || exit 2`;
};

/**
 * What the hook entries take from a Policy: the events and tools it runs for, and how long it may take.
 */
type HookedPolicy = Pick<Policy, 'events' | 'failMode' | 'timeout' | 'tools'>;

/**
 * The events whose tool the settings match.
 */
const TOOL_EVENTS: readonly HookEvent[] = ['PreToolUse', 'PostToolUse'];

/**
 * The `matcher` of an event's entry: the tools of its Policies on a tool event, none (every tool) when one of them runs
 * for every tool or the event has no tool.
 */
const matcherOf = (event: HookEvent, policies: readonly Pick<Policy, 'tools'>[]) => {
  if (!Array.contains(TOOL_EVENTS, event)) {
    return Option.none();
  }

  const tools = Option.all(
    Array.map(policies, (policy) => {
      return Option.fromUndefinedOr(policy.tools);
    }),
  );

  return Option.map(tools, (lists) => {
    return pipe(Array.flatten(lists), Array.dedupe, Array.sort(Order.String), Array.map(toolMatcherPattern), Array.join('|'));
  });
};

/**
 * How long, in seconds, Claude Code lets the kit's hook for each event run, unless a Policy of the event needs longer:
 * a minute at a session start, which may sync a code index, and ten seconds elsewhere, as the repository's hooks had
 * before the kit. Claude Code lets a call through when its hook runs out of time, so the entry must outlast the kit's
 * own answer.
 */
const EVENT_TIMEOUTS = LookupTable.make<HookEvent, number>({
  PostToolUse: 10,
  PreToolUse: 10,
  SessionStart: 60,
  Stop: 10,
  SubagentStop: 10,
  UserPromptSubmit: 10,
});

/**
 * How much longer than its longest Policy, in seconds, the kit's hook for an event may run: the bin's start and the
 * configuration's load (at most five seconds) come before the Policies run.
 */
const TIMEOUT_MARGIN = 10;

/**
 * The timeout, in whole seconds, of the kit's entry for an event: the event's own ({@link EVENT_TIMEOUTS}), or
 * {@link TIMEOUT_MARGIN} more than the longest timeout of its Policies when that is longer.
 */
const eventTimeout = (event: HookEvent, policies: readonly Pick<Policy, 'timeout'>[]) => {
  const longest = Array.reduce(policies, 0, (seconds, policy) => {
    return Number.max(seconds, globalThis.Math.ceil(Duration.toSeconds(policy.timeout)));
  });

  return Number.max(EVENT_TIMEOUTS.get(event), longest + TIMEOUT_MARGIN);
};

/**
 * The entry the kit wants for an event, none when no Policy runs for it.
 */
const wantedGroup = (target: HookTarget, policies: readonly HookedPolicy[]) => {
  return (event: HookEvent): Option.Option<HookGroup> => {
    const active = Array.filter(policies, (policy) => {
      return Array.contains(policy.events, event);
    });

    return Option.map(Option.liftPredicate(active, Array.isReadonlyArrayNonEmpty), (eventPolicies) => {
      return {
        hooks: [
          {
            command: hookCommand(target, event, Array.contains(TOOL_EVENTS, event) ? unguardedTools(eventPolicies) : []),
            timeout: eventTimeout(event, eventPolicies),
            type: 'command',
          },
        ],
        ...Option.match(matcherOf(event, eventPolicies), {
          onNone: Function.constant({}),
          onSome: (matcher) => {
            return {
              matcher,
            };
          },
        }),
      };
    });
  };
};

/**
 * Whether a handler is one the kit wrote.
 */
const isOwnHandler = ({ command }: HookGroup['hooks'][number]) => {
  return (
    Predicate.isNotUndefined(command) &&
    Array.some(OWN_MARKERS, (marker) => {
      return pipe(command, String.includes(marker));
    })
  );
};

/**
 * Whether an entry holds only handlers the kit wrote.
 */
const isOwnGroup = (group: HookGroup) => {
  return Array.isReadonlyArrayNonEmpty(group.hooks) && Array.every(group.hooks, isOwnHandler);
};

/**
 * The entries without what the kit wrote: its own entries go, and its handlers in another tool's entry too.
 */
const foreignGroups = (groups: readonly HookGroup[]) => {
  return Array.filterMap(groups, (group) => {
    const hooks = Array.filter(group.hooks, Predicate.not(isOwnHandler));

    if (isOwnGroup(group) || Array.isReadonlyArrayEmpty(hooks)) {
      return Result.failVoid;
    }

    return Result.succeed({
      ...group,
      hooks,
    });
  });
};

/**
 * The entries of an event; none when it has none.
 */
const groupsIn = (groups: NonNullable<HookGroups>, event: string) => {
  return Option.getOrElse(Record.get(groups, event), Function.constant<readonly HookGroup[]>([]));
};

/**
 * An event's entries with the kit's wanted entry in place of its own first one, or after every other when it had
 * none; without any of the kit's when it wants none.
 */
const syncedGroups = (groups: readonly HookGroup[], wanted: Option.Option<HookGroup>) => {
  const place = Option.getOrElse(Array.findFirstIndex(groups, isOwnGroup), Function.constant(groups.length));

  return [...foreignGroups(Array.take(groups, place)), ...Option.toArray(wanted), ...foreignGroups(Array.drop(groups, place))];
};

/**
 * Every event's entries synced with the wanted ones; an event the kit leaves without entries is removed.
 */
const syncedEvents = (groups: NonNullable<HookGroups>, wanted: (event: string) => Option.Option<HookGroup>) => {
  const events = Array.union(Record.keys(groups), HookEventSchema.literals);

  const entries = Array.filterMap(events, (event) => {
    const current = groupsIn(groups, event);
    const next = syncedGroups(current, wanted(event));
    const keptEmpty = Record.has(groups, event) && Array.isReadonlyArrayEmpty(current);

    if (Array.isReadonlyArrayEmpty(next) && !keptEmpty) {
      return Result.failVoid;
    }

    const entry: readonly [string, readonly HookGroup[]] = [event, next];

    return Result.succeed(entry);
  });

  return Record.fromEntries(entries);
};

/**
 * Whether a name is that of a hook event.
 */
const isHookEvent = Schema.is(HookEventSchema);

/**
 * The entry the kit wants for an event by its name, none when it names no hook event or no Policy runs for it.
 */
const wantedFor = (target: HookTarget, policies: readonly HookedPolicy[]) => {
  return (event: string) => {
    return Option.flatMap(Option.liftPredicate(event, isHookEvent), wantedGroup(target, policies));
  };
};

/**
 * The settings with the kit's hook entries synced to the given Policies: an entry for each event at least one of them
 * runs for (matching their tools on a tool event), none for any other; every other setting and every entry of another
 * tool is kept, and the kit's entry keeps its place.
 */
export const syncHooks = (settings: SettingsFile, target: HookTarget, policies: readonly HookedPolicy[]): SettingsFile => {
  const hooks = syncedEvents(settings.hooks ?? {}, wantedFor(target, policies));

  if (Predicate.isUndefined(settings.hooks) && Record.isEmptyRecord(hooks)) {
    return settings;
  }

  return {
    ...settings,
    hooks,
  };
};

/**
 * Tells an event's entries that match from entries that differ.
 */
const sameGroups = Schema.toEquivalence(Schema.Array(HookGroupSchema));

/**
 * The entries of an event in the given settings; none when it has none.
 */
const groupsOf = (settings: SettingsFile, event: string) => {
  return groupsIn(settings.hooks ?? {}, event);
};

/**
 * How an event's entries differ from the synced ones, if they do.
 */
const eventDrift = (current: SettingsFile, synced: SettingsFile) => {
  return (event: string) => {
    const have = Array.some(groupsOf(current, event), isOwnGroup);
    const want = Array.some(groupsOf(synced, event), isOwnGroup);

    if (have && !want) {
      return Result.succeed(`${event} has an entry of harness-kit, but no Policy runs for it`);
    }

    if (want && !have) {
      return Result.succeed(`${event} has no entry of harness-kit, but Policies run for it`);
    }

    if (sameGroups(groupsOf(current, event), groupsOf(synced, event))) {
      return Result.failVoid;
    }

    return Result.succeed(`${event} has an entry of harness-kit that differs from the one the configuration needs`);
  };
};

/**
 * Each way the hook entries of the given settings differ from the synced ones, by event; none when they match.
 */
export const hookDrift = (current: SettingsFile, synced: SettingsFile) => {
  const events = Array.union(Record.keys(current.hooks ?? {}), Record.keys(synced.hooks ?? {}));

  return Array.filterMap(events, eventDrift(current, synced));
};
