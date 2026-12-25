import { withLoadDeadline } from '@microeinhundert/kit-foundation';
import { Array, Context, Effect, FileSystem, Layer, type Option, Path, pipe } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { type AdapterAccess, adapterLayer } from '#src/features/config/lib/adapter-layers.ts';
import { brokenConfigPolicies } from '#src/features/config/lib/broken-config-policy.ts';
import { configPath } from '#src/features/config/lib/config-discovery.ts';
import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { withOverride } from '#src/features/config/lib/policy-override.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import type { ConfigAdapters } from '#src/features/config/model/config-adapters.ts';
import { type ConfigPlace, ownPlace } from '#src/features/config/model/config-place.ts';
import { HARNESS_KIT_TOOL } from '#src/features/config/model/harness-kit-tool.ts';
import type { ConstructorServices, PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import type { Forge } from '#src/features/forge/model/forge.ts';
import type { ExplainedPolicies } from '#src/features/hook/lib/hook-explain.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import { type Policy, providePolicy } from '#src/features/hook/model/policy.ts';
import { PackageManagerChoice } from '#src/features/package-manager/model/package-manager-choice.ts';
import type { SupportedPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { makeProjectResolver } from '#src/features/project/lib/configured-resolver.ts';
import { placePolicy } from '#src/features/project/lib/placed-policy.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { touchPolicy } from '#src/features/session/lib/touches.ts';
import type { Tracker } from '#src/features/tracker/model/tracker.ts';

/**
 * The adapters, Policies and project settings of the configured file, its Policies built with the given constructors;
 * a loading that dies or outlasts kit-foundation's deadline fails as an unloadable configuration. The paths it declares
 * are read as if it lay at `configPlace` (`loadConfig`).
 */
const loadedConfig = (constructors: readonly PolicyConstructor[], configFile: string, configPlace: ConfigPlace = ownPlace(configFile)) => {
  return loadConfig(constructors, configFile, configPlace).pipe(withLoadDeadline(HARNESS_KIT_TOOL, configFile));
};

/**
 * A loaded configuration: its Policies and the package manager it names.
 */
interface LoadedPolicies {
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
 * The services the configured Policies get: the shared ones and the package manager the configuration names. The
 * environment is not captured: a Policy reads the one its hook call runs in.
 */
const loadedServices = (loaded: LoadedPolicies, services: Context.Context<ConstructorServices>) => {
  return pipe(services, Context.add(PackageManagerChoice, loaded.packageManager));
};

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
  const context = loadedServices(loaded, Context.merge(services, adapters));

  return Array.map(loaded.policies, (policy) => {
    return providePolicy<ConstructorServices>(withOverride(policy), context);
  });
});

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
      packageManager: config.packageManager,
      policies: Array.map(config.policies, placePolicy(resolver)),
    },
    services,
    adapterLayer(config.adapters, request.access),
  );

  return HookPolicies.of({
    policies,
  });
});

/**
 * The Policies of the configuration at the given path that run at `harness-kit settings sync` (`onSettingsSync`) rather
 * than on a hook event, each placed with the configuration's project resolver and ready to run with read-only adapters
 * built into the caller's scope, the paths it declares read as if it lay at `configPlace` (`loadConfig`). Fails with
 * the configuration's failure.
 */
export const settingsSyncPolicies = Effect.fn('settingsSyncPolicies')(function* (configFile: string, configPlace: ConfigPlace) {
  const services = yield* constructorServices;
  const config = yield* loadedConfig(BUILT_IN_CONSTRUCTORS, configFile, configPlace);
  const resolver = yield* makeProjectResolver(config.projects);

  const syncing = Array.filter(config.policies, (policy) => {
    return policy.onSettingsSync === true;
  });

  return yield* readyPolicies(
    {
      packageManager: config.packageManager,
      policies: Array.map(syncing, placePolicy(resolver)),
    },
    services,
    adapterLayer(config.adapters, 'read-only'),
  );
});

/**
 * The Policies a hook runs for the configuration `--config` names, or the one at the repository root: its configured
 * Policies, each placed where its `stack` or `whenFile` runs it with the configuration's project resolver, or, when it
 * cannot be used, the broken configuration's Policies, which name the problem and its fix to the agent, each with
 * the {@link ConstructorServices} its rule may use, the adapters with the given access built into the caller's scope.
 * It never fails.
 */
export const configuredPolicies = Effect.fn('configuredPolicies')(function* (constructors: readonly PolicyConstructor[], flag: Option.Option<string>, access: AdapterAccess = 'read-write') {
  const services = yield* constructorServices;

  const request: PolicyRequest = {
    access,
    flag,
  };

  return yield* placedPolicies(constructors, request, services).pipe(
    Effect.catch((error) => {
      const broken = brokenConfigPolicies(error);

      return Effect.succeed(
        HookPolicies.of({
          policies: Array.map(broken, (policy) => {
            return providePolicy(policy, services);
          }),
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
 * read it: its adapters, the files of its `extend` chain, its tracker settings, the native permission rules and sandbox
 * it writes, and every Policy a hook of it runs, its own and the kit's, built with the built-in constructors, for what
 * they say about where they run (the kit's own still need their services to run). The paths it declares are read as if
 * it lay at `configPlace`, its own path unless it is proposed for another (`loadConfig`).
 * Fails with the configuration's failure where a hook would fall back to the broken configuration's Policies.
 */
export const activeConfig = Effect.fn('activeConfig')(function* (configFile: string, configPlace: ConfigPlace = ownPlace(configFile)) {
  const loaded = yield* loadedConfig(BUILT_IN_CONSTRUCTORS, configFile, configPlace);

  return {
    adapters: loaded.adapters,
    files: loaded.files,
    hookBin: loaded.hookBin,
    hookRuntime: loaded.hookRuntime,
    packageManager: loaded.packageManager,
    permissions: loaded.permissions,
    policies: [...loaded.policies, touchPolicy],
    sandbox: loaded.sandbox,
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
