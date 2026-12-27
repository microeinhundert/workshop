import type { ReactElement } from 'react';

import STAGE_PICTURE from '#src/shared/ui/stage-picture.webp';

/**
 * How brightly the Stage of the picture is lit: in full, growing from the middle out as work goes on, turned low while
 * the Stage rests, or out.
 */
export type StageLight = 'full' | 'growing' | 'low' | 'out';

/**
 * Props of {@link StagePicture}: how brightly the Stage is lit, and how much of it, from 0, dark, to 1, its whole
 * width.
 */
interface StagePictureProps {
  readonly light: StageLight;
  readonly lit: number;
}

/**
 * The Stage across the whole window, dark until its lights come up from the middle out to the wings. The words beside
 * it say the same, so a screen reader passes over it.
 */
export const StagePicture = ({ light, lit }: StagePictureProps): ReactElement => {
  return (
    <div aria-hidden="true" className="stage" data-light={light}>
      <img alt="" className="stage-dark" draggable={false} src={STAGE_PICTURE} />
      <img alt="" className="stage-lit" data-lit={lit} draggable={false} src={STAGE_PICTURE} />
      <div className="stage-shade" />
    </div>
  );
};
