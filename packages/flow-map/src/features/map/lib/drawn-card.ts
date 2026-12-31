import { type Frame, narrower } from '#src/features/map/lib/frame.ts';
import { type Piece, withRoom } from '#src/features/map/model/piece.ts';
import { type Ground, onGround } from '#src/features/map/model/shapes.ts';

/**
 * The card of a block and of what hangs on one: as wide as its place, with the same room around what stands on it.
 */
export const drawnCard = (frame: Frame, ground: Ground, contentIn: (frame: Frame) => Piece): Piece => {
  const { size } = frame.look;
  const above = size('space-part');
  const beside = size('space-entry');

  const content = withRoom(contentIn(narrower(frame, 2 * beside)), {
    above,
    below: above,
    beside,
  });

  return onGround(
    {
      ...content,
      width: frame.width,
    },
    ground,
  );
};
