import { Array, MutableRef } from 'effect';

import type { AnimatedNode, MovingNode } from '#src/primitives/motion/motion.ts';

/**
 * One motion an element was asked to play: its keyframes and whether its last frame holds.
 */
export interface Played {
  readonly fill: FillMode | undefined;
  readonly keyframes: PropertyIndexedKeyframes;
}

/**
 * The document of an element whose viewer asks to reduce motion when `isReduced`.
 */
const viewedDocument = (isReduced: boolean): AnimatedNode['ownerDocument'] => {
  return {
    defaultView: {
      matchMedia: () => {
        return {
          matches: isReduced,
        };
      },
    },
  };
};

/**
 * Plays a motion by appending it to `played`, played out at once.
 */
const recordedAnimate = (played: MutableRef.MutableRef<readonly Played[]>): AnimatedNode['animate'] => {
  return (keyframes, timing) => {
    MutableRef.update(played, (all) => {
      return Array.append(all, {
        fill: timing.fill,
        keyframes,
      });
    });

    return {
      finished: Promise.resolve(),
    };
  };
};

/**
 * An element that records every motion it is asked to play, each one played out at once, sits where `place` says
 * (which a test moves to stand in for a new layout), and whose viewer asks to reduce motion when `isReduced`: a
 * recording double of what `Motion`'s bodies use of an element (`MovingNode`).
 */
export const recordingElement = (
  options: {
    readonly isReduced: boolean;
  },
  place = MutableRef.make({
    left: 0,
    top: 0,
  }),
) => {
  const played = MutableRef.make<readonly Played[]>([]);

  const node: MovingNode = {
    animate: recordedAnimate(played),
    get offsetLeft() {
      return MutableRef.get(place).left;
    },
    get offsetTop() {
      return MutableRef.get(place).top;
    },
    ownerDocument: viewedDocument(options.isReduced),
  };

  return {
    node,
    played,
  };
};
