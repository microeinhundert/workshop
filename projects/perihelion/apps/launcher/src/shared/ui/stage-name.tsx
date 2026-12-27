import type { ReactElement } from 'react';

/**
 * How the Stage shines through the name, by the one rule of the poster: how much of it is there says how much of the
 * Stage there is, and how bright it is says what the Stage does.
 *
 * - `absent`: blank letters, since the Stage is not here yet.
 * - `arriving`: in full light as far as it has arrived, from the left, and blank beyond.
 * - `packed`: all of it is there, but still without its colours.
 * - `falling`: going dark, as it closes.
 * - `full`: in full light.
 * - `rising`: dark, while its light comes up from the middle.
 * - `low`: turned down, while it rests.
 * - `out`: the bare outline of the letters, since something failed.
 * - `aside`: a small plain word that leaves the poster to a warning.
 */
export type StageLight = 'absent' | 'arriving' | 'aside' | 'falling' | 'full' | 'low' | 'out' | 'packed' | 'rising';

/**
 * Props of {@link StageName}: how the Stage shines through the name, and how much of it does, from 0 to 1, its whole
 * width.
 */
interface StageNameProps {
  readonly light: StageLight;
  readonly lit: number;
}

/**
 * The name of the app, as wide as the window, with the Stage in its letters. It is one word for a screen reader: what
 * its light says, the title below it says too.
 *
 * The picture, `stage-light.webp`, is four captures of the docs from the Floor (`floor-rise`, `rings-over-curtains`,
 * `floor-wings` and `flames`), each lit into the next in linear light, so that one Stage changes its light along the
 * name.
 */
export const StageName = ({ light, lit }: StageNameProps): ReactElement => {
  return (
    <div className="name" data-light={light}>
      <p className="name-word" data-lit={lit}>
        Perihelion
      </p>
      <div aria-hidden="true" className="name-shade" />
      <div aria-hidden="true" className="name-edge" data-lit={lit} />
    </div>
  );
};
