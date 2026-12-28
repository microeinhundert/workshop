import { Function, MutableRef, Option, Predicate } from 'effect';
import type { DOMAttributes, RefObject } from 'react';

import { useMutableRef } from '#src/shared/lib/use-mutable-ref.ts';

/**
 * Who is told of a hand on a timeline: of every moment on the way, and of the last one as the hand lets go.
 */
export interface TimelineListener {
  readonly onHold: (moment: number) => void;
  readonly onRelease: (moment: number) => void;
}

/**
 * What the whole timeline listens to.
 */
type LineProps = Pick<DOMAttributes<HTMLDivElement>, 'onBlur' | 'onKeyDownCapture' | 'onKeyUp' | 'onPointerDownCapture'>;

/**
 * What a hand on a timeline does.
 */
interface TimelineHand {
  /**
   * The library says that the hand is done, which it does after every repeat of a key that stays down, too.
   */
  readonly end: () => void;
  readonly letGo: () => void;
  readonly lineProps: LineProps;
  readonly move: (moment: number) => void;
}

/**
 * Tells a listener for as long as the timeline is on the page: a hand can still be there once it is gone.
 */
const whileThere = ({ onHold, onRelease }: TimelineListener, elementRef: RefObject<Element | null>): TimelineListener => {
  /**
   * Passes a moment on, unless the timeline is gone.
   */
  const whenThere = (tell: (moment: number) => void) => {
    return (moment: number) => {
      if (Predicate.isNotNull(elementRef.current)) {
        tell(moment);
      }
    };
  };

  return {
    onHold: whenThere(onHold),
    onRelease: whenThere(onRelease),
  };
};

/**
 * Notes a key that goes down, and lets go as it comes up, as the focus leaves, and before a pointer takes hold.
 */
const lineProps = (isKeyDown: MutableRef.MutableRef<boolean>, letGo: () => void): LineProps => {
  return {
    onBlur: letGo,
    onKeyDownCapture: () => {
      MutableRef.set(isKeyDown, true);
    },
    onKeyUp: letGo,
    onPointerDownCapture: letGo,
  };
};

/**
 * Follows a hand on a timeline, whose element this is, and tells once where it let go. A key that stays down is one
 * hand until it comes up.
 */
export const useTimelineHand = (listener: TimelineListener, elementRef: RefObject<Element | null>): TimelineHand => {
  const isKeyDown = useMutableRef(false);
  const moved = useMutableRef(Option.none<number>());
  const { onHold, onRelease } = whileThere(listener, elementRef);

  /**
   * Ends whatever the hand did, and tells of it where it moved the timeline.
   */
  const letGo = () => {
    MutableRef.set(isKeyDown, false);

    Option.match(MutableRef.getAndSet(moved, Option.none()), {
      onNone: Function.constVoid,
      onSome: onRelease,
    });
  };

  return {
    end: () => {
      if (!MutableRef.get(isKeyDown)) {
        letGo();
      }
    },
    letGo,
    lineProps: lineProps(isKeyDown, letGo),
    move: (moment) => {
      MutableRef.set(moved, Option.some(moment));
      onHold(moment);
    },
  };
};
