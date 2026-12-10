import { Array, Function, MutableRef } from 'effect';

import type { AnimatedNode, MovingNode, Playing } from '#src/shared/ui/motion/motion.ts';

/**
 * One motion an element was asked to play: its keyframes and whether its last frame holds.
 */
export interface Played {
  readonly fill: FillMode | undefined;
  readonly keyframes: PropertyIndexedKeyframes;
}

/**
 * How a recording element behaves.
 */
export interface RecordingOptions {
  /**
   * Whether each motion the element plays runs until it is cancelled instead of playing out at once.
   */
  readonly isEndless?: boolean;
  /**
   * Whether the viewer of the element asks to reduce motion.
   */
  readonly isReduced: boolean;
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
 * A motion that counts its cancels in `cancelled`: played out at once, or, when `isEndless`, running until it is
 * cancelled, which cuts it short as a Web Animation's cancel does.
 */
const playing = (isEndless: boolean, cancelled: MutableRef.MutableRef<number>): Playing => {
  const { promise, reject, resolve } = Promise.withResolvers<void>();

  /**
   * Counts the cancel and cuts the motion short, which rejects a motion still running as a Web Animation's cancel
   * does.
   */
  const cancel = () => {
    MutableRef.increment(cancelled);
    reject(new DOMException('The motion was cancelled.', 'AbortError'));
  };

  // A Web Animation marks its finished promise as handled when it cancels, so a cancel nobody waits for rejects
  // quietly.
  promise.catch(Function.constVoid);

  if (!isEndless) {
    resolve();
  }

  return {
    cancel,
    finished: promise,
  };
};

/**
 * Plays a motion by appending it to `played`, counting its cancels in `cancelled`.
 */
const recordedAnimate = (played: MutableRef.MutableRef<readonly Played[]>, cancelled: MutableRef.MutableRef<number>, isEndless: boolean): AnimatedNode['animate'] => {
  return (keyframes, timing) => {
    MutableRef.update(played, (all) => {
      return Array.append(all, {
        fill: timing.fill,
        keyframes,
      });
    });

    return playing(isEndless, cancelled);
  };
};

/**
 * An element that records every motion it is asked to play and counts the motions cancelled, sits where `place` says
 * (which a test moves to stand in for a new layout), and behaves as `options` say: a recording double of what
 * `Motion`'s bodies use of an element (`MovingNode`).
 */
export const recordingElement = (
  options: RecordingOptions,
  place = MutableRef.make({
    left: 0,
    top: 0,
  }),
) => {
  const played = MutableRef.make<readonly Played[]>([]);
  const cancelled = MutableRef.make(0);

  const node: MovingNode = {
    animate: recordedAnimate(played, cancelled, options.isEndless ?? false),
    get offsetLeft() {
      return MutableRef.get(place).left;
    },
    get offsetTop() {
      return MutableRef.get(place).top;
    },
    ownerDocument: viewedDocument(options.isReduced),
  };

  return {
    cancelled,
    node,
    played,
  };
};
