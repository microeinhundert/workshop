import { Duration, MutableRef, Option, Predicate } from 'effect';
import { type DOMAttributes, type RefObject, useEffect, useEffectEvent } from 'react';

import { useLatest } from '#src/shared/lib/use-latest.ts';
import { useMutableRef } from '#src/shared/lib/use-mutable-ref.ts';
import { type Pause, usePause } from '#src/shared/lib/use-pause.ts';
import { isHeld, NO_GRIP, type TimelineGrip, withKey, withoutKey, withoutKeys, withoutPointer, withPointer } from '#src/shared/ui/timeline-grip.ts';

/**
 * Who is told of a hand on a timeline.
 */
export interface TimelineListener {
  /**
   * The hand was taken away before it let go, so the person chose no moment.
   */
  readonly onCancel: () => void;
  /**
   * The hand is at this moment, on its way to another.
   */
  readonly onHold: (moment: number) => void;
  /**
   * The hand let go at this moment.
   */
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
   * A pointer is taken away, as by the system: gives whether it held the timeline.
   */
  readonly cancelPointer: Predicate.Predicate<number>;
  readonly liftPointer: (id: number) => void;
  readonly lineProps: LineProps;
  readonly move: (moment: number) => void;
}

/**
 * How long after a step the next one still belongs to it. A screen reader
 * moves a timeline in steps, without a key or a pointer that is let go of.
 */
const BETWEEN_STEPS = Duration.millis(300);

/**
 * The moment a hand has moved a timeline to: gives what moves it on, and what ends the movement and tells of it where
 * there was one. A timeline that is gone, whose element this was, moves no more.
 */
const useMovement = (listener: TimelineListener, elementRef: RefObject<Element | null>) => {
  const latest = useLatest(listener);
  const moved = useMutableRef(Option.none<number>());

  /**
   * Ends the movement.
   */
  const end = (tell: (listening: TimelineListener, moment: number) => void) => {
    const moment = MutableRef.getAndSet(moved, Option.none());

    if (Option.isSome(moment)) {
      tell(MutableRef.get(latest), moment.value);
    }
  };

  return {
    end,
    move: (moment: number) => {
      if (Predicate.isNotNull(elementRef.current)) {
        MutableRef.set(moved, Option.some(moment));
        MutableRef.get(latest).onHold(moment);
      }
    },
  };
};

/**
 * What changes what holds a timeline.
 */
type GripChange = (before: TimelineGrip) => TimelineGrip;

/**
 * What holds a timeline, and what notes that something takes hold of it or leaves it.
 */
interface Grip {
  /**
   * Whether this pointer holds the timeline.
   */
  readonly hasPointer: Predicate.Predicate<number>;
  readonly isHeld: () => boolean;
  /**
   * Notes what leaves the timeline: gives whether it was the last that held it.
   */
  readonly loosen: Predicate.Predicate<GripChange>;
  /**
   * Notes what takes hold of the timeline: gives whether anything holds it now.
   */
  readonly tighten: Predicate.Predicate<GripChange>;
}

/**
 * Follows what holds a timeline.
 */
const useGrip = (): Grip => {
  const grip = useMutableRef(NO_GRIP);

  return {
    hasPointer: (id) => {
      return Option.contains(MutableRef.get(grip).pointer, id);
    },
    isHeld: () => {
      return isHeld(MutableRef.get(grip));
    },
    loosen: (next: GripChange) => {
      return isHeld(MutableRef.getAndUpdate(grip, next)) && !isHeld(MutableRef.get(grip));
    },
    tighten: (next: GripChange) => {
      return isHeld(MutableRef.updateAndGet(grip, next));
    },
  };
};

/**
 * What a hand does as something takes hold of the timeline, as something leaves it, and as it is done with it.
 */
interface HandChanges {
  readonly grasp: (next: GripChange) => void;
  readonly letGo: () => void;
  readonly loosen: (next: GripChange) => void;
}

/**
 * What the timeline hears of the keys, the pointer and the focus.
 * A step that was not let go of yet is as the focus leaves.
 */
const lineProps = ({ grasp, letGo, loosen }: HandChanges): LineProps => {
  return {
    onBlur: () => {
      loosen(withoutKeys);
      letGo();
    },
    onKeyDownCapture: ({ nativeEvent }) => {
      grasp(withKey(nativeEvent));
    },
    onKeyUp: ({ nativeEvent }) => {
      loosen(withoutKey(nativeEvent));
    },
    onPointerDownCapture: ({ button, pointerId }) => {
      // The library moves the knob with no other button, whatever key is held with it.
      if (button === 0) {
        grasp(withPointer(pointerId));
      }
    },
  };
};

/**
 * What takes hold of a timeline and lets go of it, once nothing holds it
 * any more. What takes hold takes over a step that was not let go of yet.
 */
const handChanges = (grip: Grip, pause: Pause, release: () => void): HandChanges => {
  /**
   * Lets go, unless something still holds the timeline.
   */
  const letGo = () => {
    if (!grip.isHeld()) {
      pause.stop();
      release();
    }
  };

  return {
    grasp: (next) => {
      if (grip.tighten(next)) {
        pause.stop();
      }
    },
    letGo,
    loosen: (next) => {
      if (grip.loosen(next)) {
        letGo();
      }
    },
  };
};

/**
 * Tells that the hand was taken away.
 */
const cancelled = ({ onCancel }: TimelineListener) => {
  onCancel();
};

/**
 * Tells that the hand let go at a moment.
 */
const released = ({ onRelease }: TimelineListener, moment: number) => {
  onRelease(moment);
};

/**
 * Does something as the component goes.
 */
const useLeave = (onLeave: () => void) => {
  const leave = useEffectEvent(onLeave);

  useEffect(() => {
    return () => {
      leave();
    };
  }, []);
};

/**
 * Follows a hand on a timeline, whose element this is, and tells once where it let go: when the last key and the
 * pointer that held it are up. The library tells of an end after every repeat of a key, and with the handlers of the
 * render in which a pointer was pressed, so its own is not used.
 *
 * A step that still waits as the timeline goes is let go of, since the
 * person chose its moment. What a key or a pointer still held is taken away.
 */
export const useTimelineHand = (listener: TimelineListener, elementRef: RefObject<Element | null>): TimelineHand => {
  const { end, move } = useMovement(listener, elementRef);
  const grip = useGrip();
  const pause = usePause(BETWEEN_STEPS);

  const changes = handChanges(grip, pause, () => {
    end(released);
  });

  useLeave(() => {
    end(grip.isHeld() ? cancelled : released);
  });

  return {
    cancelPointer: (id) => {
      const isOurs = grip.hasPointer(id);

      if (grip.loosen(withoutPointer(id))) {
        end(cancelled);
      }

      return isOurs;
    },
    liftPointer: (id) => {
      changes.loosen(withoutPointer(id));
    },
    lineProps: lineProps(changes),
    move: (moment) => {
      move(moment);

      if (!grip.isHeld()) {
        pause.start(changes.letGo);
      }
    },
  };
};
