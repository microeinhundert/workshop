import { Predicate } from 'effect';
import type { ReactElement } from 'react';

import '#src/shared/ui/name.css';

/**
 * How the picture shines through the name. How much of it is there says how much of the thing itself there is, and how
 * bright it is says what that does.
 *
 * - `fill`: lit from the left as far as the part, from 0 to 1, with a bright edge, and unlit beyond.
 * - `fill-low`: the same, turned down while it rests.
 * - `line`: all of it is there, lit up to a line that stands at the part, and dim beyond.
 * - `line-low`: the same, turned down while it rests.
 * - `absent`: unlit letters along which a dim light passes, since nothing is known yet.
 * - `packed`: all of it is there but without its colours, and a dim light passes.
 * - `rising`: dark, while its light comes up from the middle.
 * - `lit`: in full light.
 * - `low`: turned down, while it rests.
 * - `falling`: going dark.
 * - `outline`: the bare outline of the letters, since something failed.
 * - `unlit`: the plain letters, which leave the light to a warning.
 */
export type NameLight =
  | {
      readonly kind: 'absent' | 'falling' | 'lit' | 'low' | 'outline' | 'packed' | 'rising' | 'unlit';
    }
  | {
      readonly kind: 'fill' | 'fill-low' | 'line' | 'line-low';
      readonly part: number;
    };

/**
 * Where the name stands: whole, at the head of a poster, or cropped by the lower edge of the window, below a page.
 */
export type NamePlace = 'cropped' | 'whole';

/**
 * Props of {@link Name}: how the picture shines through it, and where it stands.
 */
interface NameProps {
  readonly light: NameLight;
  readonly place: NamePlace;
}

/**
 * The name itself.
 */
const WORD = 'Perihelion';

/**
 * How much of the name the light covers, from 0 to 1.
 */
const partOf = (light: NameLight): number => {
  if (Predicate.hasProperty(light, 'part')) {
    return light.part;
  }

  if (light.kind !== 'absent') {
    return 1;
  }

  return 0;
};

/**
 * The name of the app, as wide as the window, with the Stage in its letters. It is one and the same on every screen: it
 * travels between its two places and carries the state in its light. What its light says, the title and the header say
 * too, so a screen reader reads one word at the head of a poster, and nothing below a page.
 *
 * The picture, `stage-light.webp`, is four captures of the docs from the Floor (`floor-rise`, `rings-over-curtains`,
 * `floor-wings` and `flames`), each lit into the next in linear light, so that one Stage changes its light along the
 * name.
 */
export const Name = ({ light, place }: NameProps): ReactElement => {
  const part = partOf(light);

  return (
    <div aria-hidden={place === 'cropped'} className="name" data-light={light.kind} data-place={place}>
      <p className="name-letters name-letters-high" data-part={part} data-word={WORD}>
        {WORD}
      </p>
      <p aria-hidden="true" className="name-letters name-letters-low" data-part={part} data-word={WORD}>
        {WORD}
      </p>
      <div className="name-shade" data-part={part} />
      <div className="name-beyond" data-part={part} />
      <div className="name-edge" data-part={part} />
    </div>
  );
};
