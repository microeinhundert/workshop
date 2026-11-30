import { Effect, Layer, type Option } from 'effect';

import { adapterLayer } from '#src/features/config/lib/adapter-layers.ts';
import { configPath } from '#src/features/config/lib/config-discovery.ts';
import { activeConfig } from '#src/features/config/lib/policy-source.ts';

/**
 * The adapters of the configuration `--config` names, or the one at the repository root, as a layer: the `Forge` and
 * the `Tracker` its `forge` and `tracker` adapters answer (an executable, or the kit's GitHub or Jira adapters), and
 * the adapters themselves (`ConfigAdapters`), exactly as its Policies get them. A command that reads the tracker or the
 * forge, such as `harness-kit tracker`, provides it with its `--config` flag. It fails with the configuration's failure
 * when the configuration cannot be used; an adapter it does not name, or one that cannot be built, fails each call with
 * `ExternalSetupFailed`. It needs the file system, paths and a process spawner (`NodeServices.layer`); the Jira tracker
 * runs on the `HttpClient` of the context, else on `fetch`.
 */
export const configuredAdapterLayer = (flag: Option.Option<string>) => {
  return Layer.unwrap(
    Effect.gen(function* () {
      const configFile = yield* configPath(flag);
      const config = yield* activeConfig(configFile);

      return adapterLayer(config.adapters);
    }),
  );
};
