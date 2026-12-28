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
  /**
   * Whether it was down before and only repeats.
   */
  readonly repeat: boolean;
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
 * Whether a key only changes what another one does.
 */
const isModifier = ({ key }: PressedKey): boolean => {
  return Array.contains(MODIFIERS, key);
};

/**
 * A key goes down. One that repeats without having gone down is the one that was held, under another code: an arrow is
 * Home while Fn is down, and may be itself again once Fn has come up.
 */
export const withKey = (pressed: PressedKey) => {
  return (grip: TimelineGrip): TimelineGrip => {
    if (isModifier(pressed) || HashSet.has(grip.keys, pressed.code)) {
      return grip;
    }

    return Struct.assign(grip, {
      keys: HashSet.add(pressed.repeat ? NO_GRIP.keys : grip.keys, pressed.code),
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
 * A key comes up. All of them have where it was not held, since it may be one that was, under another code
 * ({@link withKey}), and where it is Command, since a Mac tells of no other key that comes up while that is down.
 */
export const withoutKey = (lifted: PressedKey) => {
  return (grip: TimelineGrip): TimelineGrip => {
    if (HashSet.has(grip.keys, lifted.code)) {
      return Struct.assign(grip, {
        keys: HashSet.remove(grip.keys, lifted.code),
      });
    }

    if (isModifier(lifted) && lifted.key !== 'Meta') {
      return grip;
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
