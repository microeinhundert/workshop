import type { Mount } from '@effect/ui';
import { Array } from 'effect';

import { SettleCompleteImage } from '#src/shared/ui/preview-image/preview-image.ts';

/**
 * A scene's cursor as far as {@link expectSharedMounts} needs it: the step that acknowledges a mount.
 */
interface MountedSteps<Self> {
  readonly expectMount: (mount: Mount.Any) => Self;
}

/**
 * The mounts every instance of a shared primitive takes as it renders, which a scene fails on until a step
 * acknowledges them. A new mount in a primitive is added here once, not to the tests of each caller.
 */
const SHARED_MOUNTS: readonly Mount.Any[] = [SettleCompleteImage()];

/**
 * Acknowledges the mounts of the shared primitives a scene renders, one each (a scene that renders a primitive twice
 * names its mounts itself), so a test names only the mounts it is about.
 */
export const expectSharedMounts = <Self extends MountedSteps<Self>>(scene: Self): Self => {
  return Array.reduce(SHARED_MOUNTS, scene, (steps, mount) => {
    return steps.expectMount(mount);
  });
};
