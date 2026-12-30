import { Context, Effect, Layer, Match } from 'effect';

import { type EnginePlatform, LINUX, MAC } from '#src/shared/model/engine-platform.ts';
import { PlatformUnsupported } from '#src/shared/model/stage-failures.ts';

/**
 * What the engine differs in on the system with Node's name for it. Fails with
 * `PlatformUnsupported` for a system the stage is not built on.
 */
const enginePlatformOf = (system: string) => {
  return Match.value(system).pipe(
    Match.when('darwin', () => {
      return Effect.succeed(MAC);
    }),
    Match.when('linux', () => {
      return Effect.succeed(LINUX);
    }),
    Match.orElse(() => {
      return Effect.fail(
        PlatformUnsupported.make({
          message: `The stage is built and run on macOS and on Linux, not on ${system}.`,
        }),
      );
    }),
  );
};

/**
 * What the engine differs in on the system the command line runs on, the one place that asks which it is.
 */
export class HostPlatform extends Context.Service<HostPlatform, EnginePlatform>()('@microeinhundert/perihelion-stage-cli/shared/api/host-platform/HostPlatform') {
  /**
   * The system with Node's name for it.
   */
  static readonly layerOf = (system: string) => {
    return Layer.effect(HostPlatform, enginePlatformOf(system));
  };

  /**
   * The system this process runs on.
   */
  static readonly layer = Layer.unwrap(
    Effect.sync(() => {
      return HostPlatform.layerOf(globalThis.process.platform);
    }),
  );
}
