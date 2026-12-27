import { Capture, Look, Looks } from '#src/shared/ui/capture.tsx';
import { RigPicture } from '#src/shared/ui/rig-picture.tsx';

/**
 * The components beyond the shell's (fumadocs' defaults, steps, tabs and accordions) a page of `content/docs/` may use
 * without importing them: a picture of the stage, a set of them and the picture of the Rig.
 */
export const MDX_COMPONENTS = {
  Capture,
  Look,
  Looks,
  RigPicture,
};
