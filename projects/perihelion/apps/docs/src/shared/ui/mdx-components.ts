import { Capture, Look, Looks } from '#src/shared/ui/capture.tsx';
import { NotBuilt } from '#src/shared/ui/not-built.tsx';
import { RigPicture } from '#src/shared/ui/rig-picture.tsx';

/**
 * The components beyond the shell's (fumadocs' defaults, steps, tabs and accordions) a page of `content/docs/` may use
 * without importing them: a picture of the stage, a set of them, the picture of the Rig, and the note on a page about
 * something the stage does not have.
 */
export const MDX_COMPONENTS = {
  Capture,
  Look,
  Looks,
  NotBuilt,
  RigPicture,
};
