import { Array, Option } from 'effect';

import { drawnCard } from '#src/features/map/lib/drawn-card.ts';
import { drawnDetail, drawnName, drawnText } from '#src/features/map/lib/drawn-text.ts';
import type { Frame } from '#src/features/map/lib/frame.ts';
import type { MapAttachment } from '#src/features/map/model/flow-map-description.ts';
import type { Look } from '#src/features/map/model/look.ts';
import { linksInWords } from '#src/features/map/model/map-words.ts';
import { type Piece, piled, withRoom } from '#src/features/map/model/piece.ts';
import type { Ground } from '#src/features/map/model/shapes.ts';

/**
 * The colours of the words on an attachment.
 */
const colorsOn = ({ color }: Look, isDue: boolean) => {
  if (isDue) {
    return {
      ink: color('color-on-due'),
      quiet: color('color-on-due-quiet'),
    };
  }

  return {
    ink: color('color-ink'),
    quiet: color('color-ink-quiet'),
  };
};

/**
 * What lies behind an attachment: yellow once it is due, and paler before.
 */
const groundOf = ({ color, shadows, size }: Look, isDue: boolean): Ground => {
  const radius = size('radius-block');

  if (isDue) {
    return {
      color: color('color-due'),
      edge: Option.none(),
      radius,
      shadows: shadows('shadow-block'),
    };
  }

  return {
    color: color('color-later'),
    edge: Option.some(color('color-later-line')),
    radius,
    shadows: [],
  };
};

/**
 * What the component shows at a press, a bit further below the title.
 */
const behindIn = (frame: Frame, { details, isDue, links }: MapAttachment): Option.Option<Piece> => {
  const { quiet } = colorsOn(frame.look, isDue);

  const sentences = Array.map([...details, ...Option.toArray(linksInWords(links))], (text) => {
    return drawnDetail(frame, text, quiet);
  });

  return Option.liftPredicate(sentences, () => {
    return frame.isOpen && Array.isReadonlyArrayNonEmpty(sentences);
  }).pipe(
    Option.map(piled),
    Option.map(
      withRoom({
        above: frame.look.size('space-line'),
      }),
    ),
  );
};

/**
 * All that stands on an attachment.
 */
const contentOf = (frame: Frame, attachment: MapAttachment): Piece => {
  const { ink, quiet } = colorsOn(frame.look, attachment.isDue);

  const caption = drawnText(frame, attachment.caption, {
    color: quiet,
    step: 'caption',
    weight: 400,
  });

  const title = drawnName(frame, attachment.title, {
    color: ink,
    step: 'body',
  });

  return piled([
    caption,
    withRoom(title, {
      above: frame.look.size('space-line'),
    }),
    ...Option.toArray(behindIn(frame, attachment)),
  ]);
};

/**
 * What hangs on a block.
 */
export const drawnAttachment = (frame: Frame, attachment: MapAttachment): Piece => {
  return drawnCard(frame, groundOf(frame.look, attachment.isDue), (inner) => {
    return contentOf(inner, attachment);
  });
};
