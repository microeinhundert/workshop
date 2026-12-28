import { Array, HashSet, Option, Struct } from 'effect';

/**
 * What holds a timeline: the keys that are down on it, by their places on the keyboard, and the pointer that was
 * pressed on it.
 */
export interface TimelineGrip {
  readonly keys: HashSet.HashSet<string>;
  readonly pointer: Option.Option<number>;
}

/**
 * A key as the page is told of it.
 */
interface PressedKey {
  readonly code: string;
  readonly key: string;
}

/**
 * The keys that only change what another one does, and hold nothing themselves.
 */
const MODIFIERS: readonly string[] = ['Alt', 'AltGraph', 'CapsLock', 'Control', 'Fn', 'Meta', 'Shift'];

/**
 * A timeline nothing holds.
 */
export const NO_GRIP: TimelineGrip = {
  keys: HashSet.empty(),
  pointer: Option.none(),
};

/**
 * Whether something holds the timeline.
 */
export const isHeld = ({ keys, pointer }: TimelineGrip): boolean => {
  return HashSet.size(keys) > 0 || Option.isSome(pointer);
};

/**
 * A key goes down.
 */
export const withKey = ({ code, key }: PressedKey) => {
  return (grip: TimelineGrip): TimelineGrip => {
    if (Array.contains(MODIFIERS, key)) {
      return grip;
    }

    return Struct.assign(grip, {
      keys: HashSet.add(grip.keys, code),
    });
  };
};

/**
 * No key is known to be down any more, as when the focus leaves.
 */
export const withoutKeys = (grip: TimelineGrip): TimelineGrip => {
  return Struct.assign(grip, {
    keys: NO_GRIP.keys,
  });
};

/**
 * A key comes up. A Mac tells of no other key that comes up while Command is down, so all of them have as it does.
 */
export const withoutKey = ({ code, key }: PressedKey) => {
  return (grip: TimelineGrip): TimelineGrip => {
    if (key !== 'Meta') {
      return Struct.assign(grip, {
        keys: HashSet.remove(grip.keys, code),
      });
    }

    return withoutKeys(grip);
  };
};

/**
 * A pointer is pressed on the timeline. The first one holds it, and another finger changes nothing.
 */
export const withPointer = (id: number) => {
  return (grip: TimelineGrip): TimelineGrip => {
    return Struct.assign(grip, {
      pointer: Option.orElse(grip.pointer, () => {
        return Option.some(id);
      }),
    });
  };
};

/**
 * A pointer comes up or is taken away, wherever it is by then.
 */
export const withoutPointer = (id: number) => {
  return (grip: TimelineGrip): TimelineGrip => {
    return Struct.assign(grip, {
      pointer: Option.filter(grip.pointer, (held) => {
        return held !== id;
      }),
    });
  };
};
