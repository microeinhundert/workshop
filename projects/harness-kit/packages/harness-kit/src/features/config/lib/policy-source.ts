import { withLoadDeadline } from '@microeinhundert/kit-foundation';
import { Array, Context, Effect, FileSystem, Function, Layer, Option, Path, pipe } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { type AdapterAccess, adapterLayer } from '#src/features/config/lib/adapter-layers.ts';
import { brokenConfigPolicies } from '#src/features/config/lib/broken-config-policy.ts';
import { configPath } from '#src/features/config/lib/config-discovery.ts';
import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { allowFilePath, withOverride } from '#src/features/config/lib/policy-override.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import type { ConfigAdapters } from '#src/features/config/model/config-adapters.ts';
import { ConfigChain, type ConfigChainFiles } from '#src/features/config/model/config-chain.ts';
import { HARNESS_KIT_TOOL } from '#src/features/config/model/harness-kit-tool.ts';
import type { ConstructorServices, PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import type { Forge } from '#src/features/forge/model/forge.ts';
import { appendUnresolved } from '#src/features/hook/api/unresolved-log.ts';
import type { ExplainedPolicies } from '#src/features/hook/lib/hook-explain.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import { type Policy, providePolicy } from '#src/features/hook/model/policy.ts';
import { UNLOGGED_ASK, type UnresolvedHandling, type UnresolvedSettings } from '#src/features/hook/model/unresolved-commands.ts';
import { PackageManagerChoice } from '#src/features/package-manager/model/package-manager-choice.ts';
import type { SupportedPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { makeProjectResolver } from '#src/features/project/lib/configured-resolver.ts';
import { placePolicy } from '#src/features/project/lib/placed-policy.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { touchPolicy } from '#src/features/session/lib/touches.ts';
import type { Tracker } from '#src/features/tracker/model/tracker.ts';

/**
 * The adapters, Policies and project settings of the configured file, its Policies built with the given constructors;
 * a loading that dies or outlasts kit-foundation's deadline fails as an unloadable configuration.
 */
const loadedConfig = (constructors: readonly PolicyConstructor[], configFile: string) => {
  return loadConfig(constructors, configFile).pipe(withLoadDeadline(HARNESS_KIT_TOOL, configFile));
};

/**
 * A loaded configuration: its Policies, the files of its `extend` chain, the log of unresolved commands and the package
 * manager it names.
 */
export interface LoadedPolicies {
  readonly files: readonly string[];
  readonly logFiles: readonly string[];
  readonly packageManager: Option.Option<SupportedPackageManager>;
  readonly policies: readonly Policy<ConstructorServices>[];
}

/**
 * The services a policy source runs on: those a constructor's Policy may use that do not come from the configuration.
 */
export type SourceServices = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path | SessionState;

/**
 * The services a policy source runs on, from the context.
 */
const constructorServices = Effect.map(Effect.context<SourceServices>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem, Path.Path, SessionState));

/**
 * The services the configured Policies get: the shared ones, the loaded configuration's files with the allow files of
 * its overrides, and the package manager it names. The environment is not captured: a
 * Policy reads the one its hook call runs in.
 */
const loadedServices = Effect.fnUntraced(function* (loaded: LoadedPolicies, services: Context.Context<ConstructorServices>) {
  const allowFiles = yield* Effect.forEach(
    Array.flatMap(loaded.policies, (policy) => {
      return Option.toArray(Option.fromUndefinedOr(policy.override?.allowFile));
    }),
    allowFilePath,
    {
      concurrency: 1,
    },
  );

  const chain: ConfigChainFiles = {
    allowFiles: Array.dedupe(allowFiles),
    files: loaded.files,
    logFiles: loaded.logFiles,
  };

  return pipe(services, Context.add(ConfigChain, chain), Context.add(PackageManagerChoice, loaded.packageManager));
});

/**
 * The services the configured adapters give the Policies, as `adapterLayer` builds them.
 */
type AdapterLayer = Layer.Layer<ConfigAdapters | Forge | Tracker, never, ChildProcessSpawner.ChildProcessSpawner>;

/**
 * The configured Policies ready to run: each with its override applied and the services it may use provided, the
 * given adapters among them. The adapters are built into the caller's scope, which must last as long as the Policies
 * run (the hook's answer, `explain`, `runHook`), so a resource an adapter holds is released only after the last call.
 */
export const readyPolicies = Effect.fnUntraced(function* (loaded: LoadedPolicies, services: Context.Context<SourceServices>, adapterServices: AdapterLayer) {
  const adapters = yield* Layer.build(adapterServices).pipe(Effect.provideContext(services));
  const context = yield* loadedServices(loaded, Context.merge(services, adapters));

  return Array.map(loaded.policies, (policy) => {
    return providePolicy<ConstructorServices>(withOverride(policy), context);
  });
});

/**
 * How the hook handles the Bash calls the guards cannot resolve under the given settings: their mode, and their log
 * appended with the source's file system where they name one.
 */
const unresolvedHandling = (settings: UnresolvedSettings, services: Context.Context<SourceServices>): UnresolvedHandling => {
  return {
    mode: settings.mode,
    record: (entry) => {
      return Option.match(settings.log, {
        onNone: Function.constant(Effect.void),
        onSome: (file) => {
          return appendUnresolved(file)(entry).pipe(Effect.provideContext(services));
        },
      });
    },
  };
};

/**
 * Which configuration a policy source reads and what its Policies may do through the adapters.
 */
interface PolicyRequest {
  /**
   * What its Policies may do through the adapters.
   */
  readonly access: AdapterAccess;
  /**
   * The `--config` flag.
   */
  readonly flag: Option.Option<string>;
}

/**
 * The configured Policies of the configuration `--config` names, or the one at the repository root, each placed where
 * its `stack` or `whenFile` runs it with the configuration's project resolver, and ready to run.
 */
const placedPolicies = Effect.fnUntraced(function* (constructors: readonly PolicyConstructor[], request: PolicyRequest, services: Context.Context<SourceServices>) {
  const configFile = yield* configPath(request.flag);
  const config = yield* loadedConfig(constructors, configFile);
  const resolver = yield* makeProjectResolver(config.projects);

  const policies = yield* readyPolicies(
    {
      files: config.files,
      logFiles: Option.toArray(config.unresolvedCommands.log),
      packageManager: config.packageManager,
      policies: Array.map(config.policies, placePolicy(resolver)),
    },
    services,
    adapterLayer(config.adapters, request.access),
  );

  return HookPolicies.of({
    policies,
    unresolvedCommands: unresolvedHandling(config.unresolvedCommands, services),
  });
});

/**
 * The Policies a hook runs for the configuration `--config` names, or the one at the repository root: its configured
 * Policies, each placed where its `stack` or `whenFile` runs it with the configuration's project resolver, or, when it
 * cannot be used, the broken configuration's Policies, which deny tool calls with the problem and its fix, each with
 * the {@link ConstructorServices} its rule may use, the adapters with the given access built into the caller's scope.
 * It never fails.
 */
export const configuredPolicies = Effect.fn('configuredPolicies')(function* (constructors: readonly PolicyConstructor[], flag: Option.Option<string>, access: AdapterAccess = 'read-write') {
  const path = yield* Path.Path;
  const services = yield* constructorServices;

  const request: PolicyRequest = {
    access,
    flag,
  };

  return yield* placedPolicies(constructors, request, services).pipe(
    Effect.catch((error) => {
      const broken = brokenConfigPolicies(error, (cwd, file) => {
        return path.resolve(cwd, file);
      });

      return Effect.succeed(
        HookPolicies.of({
          policies: Array.map(broken, (policy) => {
            return providePolicy(policy, services);
          }),
          unresolvedCommands: UNLOGGED_ASK,
        }),
      );
    }),
  );
});

/**
 * The Policies every hook runs after the configured ones, whatever the configuration, with the services they need:
 * `touchPolicy` records the working copy and branch of every edit, for stop checks to judge.
 */
const builtInPolicies = Effect.gen(function* () {
  const services = yield* Effect.map(Effect.context<Path.Path | SessionState>(), Context.pick(Path.Path, SessionState));

  const policies: readonly Policy[] = [providePolicy(touchPolicy, services)];

  return policies;
});

/**
 * The configuration at the given path as `harness-kit settings`, `harness-kit config check` and `harness-kit tracker`
 * read it: its adapters, its tracker settings, and every Policy a hook of it runs, its own and the kit's, built with
 * the built-in constructors, for what they say about where they run (the kit's own still need their services to run).
 * Fails with the configuration's failure where a hook would fall back to the broken configuration's Policies.
 */
export const activeConfig = Effect.fn('activeConfig')(function* (configFile: string) {
  const loaded = yield* loadedConfig(BUILT_IN_CONSTRUCTORS, configFile);

  return {
    adapters: loaded.adapters,
    hookBin: loaded.hookBin,
    hookRuntime: loaded.hookRuntime,
    packageManager: loaded.packageManager,
    policies: [...loaded.policies, touchPolicy],
    tracker: loaded.tracker,
  };
});

/**
 * The Policies a hook of the configuration `--config` names, or the one at the repository root, runs: the configured
 * ones, and the kit's own (`internal`, which run after them and which `explain` does not list), each with the services
 * of the context; `harness-kit explain` builds them on a session state that writes nothing (`withoutStateWrites`), and
 * their tracker refuses every operation that changes it.
 */
export const explainedPolicies = Effect.fn('explainedPolicies')(function* (flag: Option.Option<string>) {
  const configured = yield* configuredPolicies(BUILT_IN_CONSTRUCTORS, flag, 'read-only');
  const internal = yield* builtInPolicies;

  const explained: ExplainedPolicies = {
    configured: configured.policies,
    internal,
    mode: configured.unresolvedCommands?.mode ?? 'ask',
  };

  return explained;
});

/**
 * Loads the Policies of the built-in constructors' configurations on the file system and paths the layer is built
 * with, followed by the kit's own Policies.
 */
const make = Effect.gen(function* () {
  const services = yield* constructorServices;
  const builtIn = yield* builtInPolicies;

  return {
    policiesFor: (flag: Option.Option<string>) => {
      return configuredPolicies(BUILT_IN_CONSTRUCTORS, flag).pipe(
        Effect.map((configured) => {
          return HookPolicies.of({
            ...configured,
            policies: [...configured.policies, ...builtIn],
          });
        }),
        Effect.provideContext(services),
      );
    },
  };
});

/**
 * Where a hook gets its Policies: from the configuration the `--config` flag names, or the one at the repository root,
 * followed by the kit's own (`touchPolicy`).
 * The command line provides it at its composition root; a test gives fixed Policies with `PolicySource.of`.
 */
export class PolicySource extends Context.Service<PolicySource>()('@microeinhundert/harness-kit/features/config/lib/policy-source/PolicySource', {
  make,
}) {
  /**
   * The configured Policies, read from the file system.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
