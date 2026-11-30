import { Array, Context, Duration, Effect, FileSystem, Layer, type Option, Path } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { adapterLayer } from '#src/features/config/lib/adapter-layers.ts';
import { configPath } from '#src/features/config/lib/config-discovery.ts';
import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { brokenConfigPolicies } from '#src/features/config/model/broken-config-policy.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { ConfigUnloadable } from '#src/features/config/model/config-failures.ts';
import type { ConstructorServices, PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { causeProblem } from '#src/features/hook/model/cause-problem.ts';
import { HookPolicies, type HookPolicyList } from '#src/features/hook/model/hook-policies.ts';
import { type Policy, providePolicy } from '#src/features/hook/model/policy.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { withoutStateWrites } from '#src/features/session/lib/state-dry-run.ts';
import { touchPolicy } from '#src/features/session/lib/touches.ts';

/**
 * How long loading the configuration may take, its modules and the configurations it extends included.
 */
export const CONFIG_LOAD_DEADLINE = Duration.seconds(5);

/**
 * The failure for a configuration whose loading died or did not finish, with the given problem.
 */
const unfinished = (configFile: string, problem: string) => {
  return ConfigUnloadable.make({
    files: [configFile],
    fix: `Make ${configFile} and the modules it imports load without throwing or waiting, then run \`harness-kit config check\` until it passes.`,
    message: `The harness configuration ${configFile} could not be loaded: ${problem}.`,
  });
};

/**
 * The adapters and Policies of the configured file, built with the given constructors; a loading that dies or
 * outlasts {@link CONFIG_LOAD_DEADLINE} fails as an unloadable configuration.
 */
const loadedConfig = (constructors: readonly PolicyConstructor[], configFile: string) => {
  return loadConfig(constructors, configFile).pipe(
    Effect.timeoutOrElse({
      duration: CONFIG_LOAD_DEADLINE,
      orElse: () => {
        return Effect.fail(unfinished(configFile, `it did not load within ${Duration.format(CONFIG_LOAD_DEADLINE)}`));
      },
    }),
    Effect.catchDefect((defect) => {
      return Effect.fail(unfinished(configFile, causeProblem(defect)));
    }),
  );
};

/**
 * The services a policy source runs on: those a constructor's Policy may use that do not come from the configuration.
 */
type SourceServices = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path | SessionState;

/**
 * The services a policy source runs on, from the context.
 */
const sourceServices = Effect.map(Effect.context<SourceServices>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem, Path.Path, SessionState));

/**
 * The Policies of the configuration at the given path, each with the {@link ConstructorServices} its rule may use.
 */
const providedPolicies = Effect.fn('providedPolicies')(function* (constructors: readonly PolicyConstructor[], configFile: string) {
  const services = yield* sourceServices;
  const loaded = yield* loadedConfig(constructors, configFile);
  const adapters = yield* Layer.build(adapterLayer(loaded.adapters));
  const context: Context.Context<ConstructorServices> = Context.merge(services, adapters);

  return Array.map(loaded.policies, (policy) => {
    return providePolicy(policy, context);
  });
}, Effect.scoped);

/**
 * The Policies a hook runs for the configuration `--config` names, or the one at the repository root: its configured
 * Policies, each with the {@link ConstructorServices} its rule may use, the `Forge` and `Tracker` of its adapters
 * included; or, when it cannot be used, the broken configuration's Policies, which deny tool calls with the problem and
 * its fix. It never fails.
 */
export const configuredPolicies = Effect.fn('configuredPolicies')(function* (constructors: readonly PolicyConstructor[], flag: Option.Option<string>) {
  const path = yield* Path.Path;

  const policies = yield* Effect.gen(function* () {
    const configFile = yield* configPath(flag);

    return yield* providedPolicies(constructors, configFile);
  }).pipe(
    Effect.catch((error) => {
      return Effect.succeed(
        brokenConfigPolicies(error, (cwd, file) => {
          return path.resolve(cwd, file);
        }),
      );
    }),
  );

  return HookPolicies.of({
    policies,
  }) satisfies HookPolicyList;
});

/**
 * The Policies every hook runs after the configured ones, whatever the configuration, with the services they need:
 * `touchPolicy` records the working copy and branch of every edit, for stop checks to judge.
 */
const builtInPolicies = Effect.gen(function* () {
  const services = yield* Effect.map(Effect.context<Path.Path | SessionState>(), Context.pick(Path.Path, SessionState));

  return [providePolicy(touchPolicy, services)] satisfies readonly Policy[];
});

/**
 * The configuration at the given path as `harness-kit settings` and `harness-kit config check` read it: its adapters,
 * and every Policy a hook of it runs, its own and the kit's, built with the built-in constructors, for what they say
 * about where they run (the kit's own still need their services to run). Fails with the configuration's failure where
 * a hook would fall back to the broken configuration's Policies.
 */
export const activeConfig = Effect.fn('activeConfig')(function* (configFile: string) {
  const loaded = yield* loadedConfig(BUILT_IN_CONSTRUCTORS, configFile);

  return {
    adapters: loaded.adapters,
    policies: [...loaded.policies, touchPolicy],
  };
});

/**
 * The Policies a hook of the configuration `--config` names, or the one at the repository root, runs, as
 * `harness-kit explain` runs them: the kit's own write nothing to the session state.
 */
export const explainedPolicies = Effect.fn('explainedPolicies')(function* (flag: Option.Option<string>) {
  const configured = yield* configuredPolicies(BUILT_IN_CONSTRUCTORS, flag);
  const builtIn = yield* withoutStateWrites(builtInPolicies);

  return [...configured.policies, ...builtIn] satisfies readonly Policy[];
});

/**
 * Loads the Policies of the built-in constructors' configurations on the file system and paths the layer is built
 * with, followed by the kit's own Policies.
 */
const make = Effect.gen(function* () {
  const services = yield* sourceServices;
  const builtIn = yield* builtInPolicies;

  return {
    policiesFor: (flag: Option.Option<string>) => {
      return configuredPolicies(BUILT_IN_CONSTRUCTORS, flag).pipe(
        Effect.map((configured) => {
          return HookPolicies.of({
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
export class PolicySource extends Context.Service<PolicySource>()('@studio/harness-kit/features/config/lib/policy-source/PolicySource', {
  make,
}) {
  /**
   * The configured Policies, read from the file system.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
