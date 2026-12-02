import { Array, Function, Number, Option, pipe } from 'effect';

/**
 * Longest gap between two layout shifts of one session window, in milliseconds.
 */
const SESSION_GAP = 1000;

/**
 * Longest session window of layout shifts, in milliseconds.
 */
const SESSION_LENGTH = 5000;

/**
 * A session window of layout shifts: its first and last shift's start and its total score.
 */
export interface ShiftWindow {
  readonly first: number;
  readonly last: number;
  readonly score: number;
}

/**
 * A layout shift: when it started and its score.
 */
interface LayoutShiftEntry {
  readonly startTime: number;
  readonly value: number;
}

/**
 * The window the shifts read so far end in: its number, and its first and last shift's start.
 */
interface WindowSpan {
  readonly first: number;
  readonly id: number;
  readonly last: number;
}

/**
 * A shift with the number of the window it falls in.
 */
interface WindowedShift {
  readonly shift: LayoutShiftEntry;
  readonly window: number;
}

/**
 * The window one more shift ends in: it joins the last window when it starts within a second of that window's last
 * shift and five seconds of its first, and opens a window of its own otherwise.
 */
const spanAfter = (span: Option.Option<WindowSpan>, startTime: number): WindowSpan => {
  return pipe(
    span,
    Option.filter((window) => {
      return startTime - window.last <= SESSION_GAP && startTime - window.first <= SESSION_LENGTH;
    }),
    Option.match({
      onNone: () => {
        return {
          first: startTime,
          id: Option.match(span, {
            onNone: Function.constant(0),
            onSome: (window) => {
              return window.id + 1;
            },
          }),
          last: startTime,
        };
      },
      onSome: (window) => {
        return {
          first: window.first,
          id: window.id,
          last: startTime,
        };
      },
    }),
  );
};

/**
 * The window one more shift ends in, with the shift tagged by its number.
 */
const windowed = (span: Option.Option<WindowSpan>, shift: LayoutShiftEntry): readonly [Option.Option<WindowSpan>, WindowedShift] => {
  const next = spanAfter(span, shift.startTime);

  return [
    Option.some(next),
    {
      shift,
      window: next.id,
    },
  ];
};

/**
 * Whether two shifts fall in the same window.
 */
const sameWindow = (self: WindowedShift, that: WindowedShift): boolean => {
  return self.window === that.window;
};

/**
 * The window the shifts of a group make: the first and last shift's start and the sum of their values.
 */
const windowOf = (group: readonly [WindowedShift, ...WindowedShift[]]): ShiftWindow => {
  return {
    first: Array.headNonEmpty(group).shift.startTime,
    last: Array.lastNonEmpty(group).shift.startTime,
    score: Array.reduce(group, 0, (total, { shift }) => {
      return total + shift.value;
    }),
  };
};

/**
 * When a layout shift started.
 */
const startOf = (shift: LayoutShiftEntry): number => {
  return shift.startTime;
};

/**
 * The session windows of layout shifts, in the order they happened.
 */
export const shiftWindows = (shifts: readonly LayoutShiftEntry[]): readonly ShiftWindow[] => {
  const ordered: readonly LayoutShiftEntry[] = Array.sortWith(shifts, startOf, Number.Order);
  const [, tagged] = Array.mapAccum(ordered, Option.none<WindowSpan>(), windowed);

  return pipe(
    tagged,
    Array.match({
      onEmpty: Array.empty<ShiftWindow>,
      onNonEmpty: (shown) => {
        return Array.map(Array.groupWith(shown, sameWindow), windowOf);
      },
    }),
  );
};
