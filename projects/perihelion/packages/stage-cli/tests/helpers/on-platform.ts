import { provideBuilt } from '@microeinhundert/effect-kit';
import { Layer } from 'effect';

import { HostPlatform } from '#src/shared/api/host-platform.ts';
import type { EnginePlatform } from '#src/shared/model/engine-platform.ts';

/**
 * Runs an effect on a system, whichever the test itself runs on.
 */
export const onPlatform = (platform: EnginePlatform) => {
  return provideBuilt(Layer.succeed(HostPlatform, platform));
};
