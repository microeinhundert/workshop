import { Array, Context, Effect, FileSystem, Function, Layer, Option, Path, type Scope } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { trackerLayer } from '#src/features/config/lib/adapter-layers.ts';
import { configPath } from '#src/features/config/lib/config-discovery.ts';
import { activeConfig } from '#src/features/config/lib/policy-source.ts';
import { type ConfiguredAdapter, TRACKER_ADAPTER } from '#src/features/config/model/config-adapters.ts';
import type { ConfigFailure } from '#src/features/config/model/config-failures.ts';
import type { TrackerSettings } from '#src/features/tracker/model/tracker-settings.ts';
import { Tracker, type TrackerPort } from '#src/features/tracker/model/tracker.ts';
import { CommandFailed } from '#src/shared/model/command-failures.ts';

/**
 * The tracker a configuration names, with what `harness-kit tracker` reads beside it.
 */
export interface ConfiguredTracker {
  readonly settings: TrackerSettings;
  readonly tracker: TrackerPort;
}

/**
 * The failure of a configuration that names no tracker: `harness-kit tracker` ends with 2, as for a missing tool, before
 * it asks anything.
 */
const UNCONFIGURED = CommandFailed.make({
  exitCode: 2,
  message:
    'harness-kit tracker needs a configured tracker: name one as `adapters.tracker` in the harness configuration, an executable (`{ "executable": "./bin/tracker" }`) or one of the kit\'s own (`{ "use": "github" | "jira", "options": { … } }`), then run `harness-kit config check`.',
});

/**
 * The failure of a configuration that cannot be used: `harness-kit tracker` ends with 2 and names its error and fix.
 */
const unusable = (failure: ConfigFailure) => {
  return CommandFailed.make({
    exitCode: 2,
    message: `${failure.message}\nFix: ${failure.fix}`,
  });
};

/**
 * The services the tracker of a configuration is found and built with.
 */
type SourceServices = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path;

/**
 * Whether the configured adapters name a tracker.
 */
const namesTracker = (adapters: readonly ConfiguredAdapter[]) => {
  return Array.some(adapters, (adapter) => {
    return adapter.name === TRACKER_ADAPTER;
  });
};

/**
 * The tracker and settings of the configuration the given `--config` flag names, or the one at the repository root.
 */
const configuredTracker = Effect.fn('configuredTracker')(function* (flag: Option.Option<string>) {
  const configFile = yield* configPath(flag).pipe(Effect.mapError(unusable));
  const config = yield* activeConfig(configFile).pipe(Effect.mapError(unusable));

  const adapters = yield* Option.liftPredicate(config.adapters, namesTracker).pipe(Effect.fromOption, Effect.mapError(Function.constant(UNCONFIGURED)));

  const context = yield* Layer.build(trackerLayer(adapters));

  const configured: ConfiguredTracker = {
    settings: config.tracker,
    tracker: Context.get(context, Tracker),
  };

  return configured;
});

/**
 * Finds the tracker of a configuration on the file system, paths and process spawner the layer is built with.
 */
const make = Effect.gen(function* () {
  const services = yield* Effect.map(Effect.context<SourceServices>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem, Path.Path));

  return {
    trackerFor: (flag: Option.Option<string>): Effect.Effect<ConfiguredTracker, CommandFailed, Scope.Scope> => {
      return configuredTracker(flag).pipe(Effect.provideContext(services));
    },
  };
});

/**
 * Where `harness-kit tracker` gets its tracker and settings: the adapter named `tracker` (an executable, or the kit's
 * GitHub Issues or Jira tracker, built by `trackerLayer` as `configuredAdapterLayer` builds it) and the `tracker`
 * settings of the configuration `--config` names, or the one at the repository root. A configuration that cannot be
 * used, or names no tracker, fails with exit 2 before anything runs. The command line builds it from
 * `TrackerSource.make` once it is loaded (`runCommandLine`, `src/app/cli/command-line.ts`), since a hook call never
 * needs it; a test gives a fake tracker with `TrackerSource.of`.
 */
export class TrackerSource extends Context.Service<TrackerSource>()('@microeinhundert/harness-kit/features/tracker/lib/tracker-source/TrackerSource', {
  make,
}) {}
