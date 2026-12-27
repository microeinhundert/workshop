import type { ReactElement } from 'react';

import STAGE_PICTURE from '#src/shared/ui/stage-picture.webp';

/**
 * Props of {@link StagePicture}: how much of the Stage is lit, from 0, dark, to 1, its whole width.
 */
interface StagePictureProps {
  readonly lit: number;
}

/**
 * The Stage across the whole window, dark until its lights come up from the middle out to the wings. The words beside
 * it say the same, so a screen reader passes over it.
 */
export const StagePicture = ({ lit }: StagePictureProps): ReactElement => {
  return (
    <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden">
      <img alt="" className="stage-dark" draggable={false} src={STAGE_PICTURE} />
      <img alt="" className="stage-lit" data-lit={lit} draggable={false} src={STAGE_PICTURE} />
      <div className="stage-shade" />
    </div>
  );
};
