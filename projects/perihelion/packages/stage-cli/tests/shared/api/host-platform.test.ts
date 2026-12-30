import { assert, describe, it } from '@effect/vitest';
import { Context, Effect, Layer } from 'effect';

import { HostPlatform } from '#src/shared/api/host-platform.ts';
import { LINUX, MAC } from '#src/shared/model/engine-platform.ts';
import { PlatformUnsupported } from '#src/shared/model/stage-failures.ts';

/**
 * What the layer of the system with Node's name for it gives.
 */
const toldOf = (system: string) => {
  return Effect.scoped(Effect.map(Layer.build(HostPlatform.layerOf(system)), Context.get(HostPlatform)));
};

describe('The system the command line runs on', () => {
  it.effect.each([
    {
      platform: MAC,
      system: 'darwin',
    },
    {
      platform: LINUX,
      system: 'linux',
    },
  ])('is told by Node’s name for it, $system', ({ platform, system }) => {
    return Effect.gen(function* () {
      const told = yield* toldOf(system);

      assert.strictEqual(told, platform);
    });
  });

  it.effect('is refused by its name where the stage is not built on it', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(toldOf('win32'));

      assert.instanceOf(failure, PlatformUnsupported);
      assert.include(failure.message, 'win32');
    });
  });
});
