import { Array, Filter, Function, Number, Option, Order, pipe, Result, Schema, String } from 'effect';
import { Url, UrlParams } from 'effect/http';

import type { LoadVitals } from '#src/features/capture/model/captured-page.ts';

/**
 * A Largest Contentful Paint candidate, painted at its start time.
 */
const ContentfulPaintEntrySchema = Schema.Struct({
  entryType: Schema.Literal('largest-contentful-paint'),
  startTime: Schema.Finite,
});

/**
 * A layout shift, with its score and whether input just preceded it (a shift that input caused does not count).
 */
const LayoutShiftEntrySchema = Schema.Struct({
  entryType: Schema.Literal('layout-shift'),
  hadRecentInput: Schema.Boolean,
  startTime: Schema.Finite,
  value: Schema.Finite,
});

/**
 * A paint, the first paint or the first contentful paint by its name.
 */
const PaintEntrySchema = Schema.Struct({
  entryType: Schema.Literal('paint'),
  name: Schema.String,
  startTime: Schema.Finite,
});

/**
 * A task that kept the main thread busy for longer than 50 ms.
 */
const LongTaskEntrySchema = Schema.Struct({
  duration: Schema.Finite,
  entryType: Schema.Literal('longtask'),
  startTime: Schema.Finite,
});

/**
 * An event, with the time from its input to the next paint after its handlers ran; part of an interaction when its
 * interaction ID is not zero.
 */
const EventEntrySchema = Schema.Struct({
  duration: Schema.Finite,
  entryType: Schema.Literal('event'),
  interactionId: Schema.Finite,
  startTime: Schema.Finite,
});

/**
 * What a page observed of itself, as `readPerformance` returns it: the entries `observePage` marked, its navigation
 * and the resources it loaded by their address.
 */
const ObservedPerformanceSchema = Schema.Struct({
  marks: Schema.Array(
    Schema.Struct({
      detail: Schema.Union([ContentfulPaintEntrySchema, LayoutShiftEntrySchema, PaintEntrySchema, LongTaskEntrySchema, EventEntrySchema]),
    }),
  ),
  navigation: Schema.Array(
    Schema.Struct({
      responseStart: Schema.Finite,
    }),
  ),
  resources: Schema.Array(
    Schema.Struct({
      name: Schema.String,
    }),
  ),
});

/**
 * What a page observed of itself.
 */
export type ObservedPerformance = typeof ObservedPerformanceSchema.Type;

/**
 * Reads what `readPerformance` returned from the page.
 */
export const decodeObservedPerformance = Schema.decodeUnknownEffect(ObservedPerformanceSchema);

/**
 * The longest a task may take before it blocks input, in milliseconds.
 */
const BLOCKING_THRESHOLD = 50;

/**
 * Longest gap between two layout shifts of one session window, in milliseconds.
 */
const SESSION_GAP = 1000;

/**
 * Longest session window of layout shifts, in milliseconds.
 */
const SESSION_LENGTH = 5000;

/**
 * The entries the page observed that `schema` describes.
 */
const entriesOf = <Entry extends ObservedPerformance['marks'][number]['detail']>(observed: ObservedPerformance, schema: Schema.Codec<Entry>) => {
  return Array.filterMap(observed.marks, ({ detail }) => {
    return pipe(detail, Filter.fromPredicate(Schema.is(schema)));
  });
};

/**
 * When the page first painted content, or zero when it did not.
 */
const firstContentfulPaint = (observed: ObservedPerformance) => {
  return pipe(
    entriesOf(observed, PaintEntrySchema),
    Array.findFirst(({ name }) => {
      return name === 'first-contentful-paint';
    }),
    Option.match({
      onNone: Function.constant(0),
      onSome: ({ startTime }) => {
        return startTime;
      },
    }),
  );
};

/**
 * The largest of some times, or zero when there are none.
 */
const latest = (times: readonly number[]) => {
  return Array.reduce(times, 0, Number.max);
};

/**
 * A session window of layout shifts: its first and last shift's start and its total score.
 */
interface ShiftWindow {
  readonly first: number;
  readonly last: number;
  readonly score: number;
}

/**
 * A layout shift.
 */
type LayoutShiftEntry = typeof LayoutShiftEntrySchema.Type;

/**
 * The windows with one more shift: it joins the last window when it starts within a second of that window's last
 * shift and five seconds of its first, and opens a window of its own otherwise.
 */
const withShift = (windows: readonly ShiftWindow[], { startTime, value }: LayoutShiftEntry) => {
  return pipe(
    Array.last(windows),
    Option.filter((window) => {
      return startTime - window.last <= SESSION_GAP && startTime - window.first <= SESSION_LENGTH;
    }),
    Option.match({
      onNone: () => {
        return Array.append(windows, {
          first: startTime,
          last: startTime,
          score: value,
        });
      },
      onSome: (window) => {
        return Array.append(Array.dropRight(windows, 1), {
          first: window.first,
          last: startTime,
          score: window.score + value,
        });
      },
    }),
  );
};

/**
 * Layout shifts in the order they happened.
 */
const ShiftOrder = Order.mapInput(Number.Order, (shift: LayoutShiftEntry) => {
  return shift.startTime;
});

/**
 * The session windows of layout shifts, in the order they happened.
 */
const shiftWindows = (shifts: readonly LayoutShiftEntry[]) => {
  return Array.reduce(Array.sort(shifts, ShiftOrder), Array.empty<ShiftWindow>(), withShift);
};

/**
 * The Cumulative Layout Shift: the score of the worst session window of shifts no input caused.
 */
const cumulativeLayoutShift = (observed: ObservedPerformance) => {
  const shifts = Array.filter(entriesOf(observed, LayoutShiftEntrySchema), ({ hadRecentInput }) => {
    return !hadRecentInput;
  });

  return latest(
    Array.map(shiftWindows(shifts), ({ score }) => {
      return score;
    }),
  );
};

/**
 * The Total Blocking Time after the first contentful paint: what every long task took beyond 50 ms.
 */
const totalBlockingTime = (observed: ObservedPerformance, fcp: number) => {
  return pipe(
    entriesOf(observed, LongTaskEntrySchema),
    Array.filterMap((entry) => {
      return pipe(
        entry,
        Filter.fromPredicate(({ startTime }) => {
          return startTime >= fcp;
        }),
        Result.map(({ duration }) => {
          return Number.max(duration - BLOCKING_THRESHOLD, 0);
        }),
      );
    }),
    Number.sumAll,
  );
};

/**
 * The Web Vitals of the page's load: Largest Contentful Paint, Cumulative Layout Shift, First Contentful Paint, Time
 * to First Byte and Total Blocking Time.
 */
export const loadVitals = (observed: ObservedPerformance): LoadVitals => {
  const fcp = firstContentfulPaint(observed);

  return {
    cls: cumulativeLayoutShift(observed),
    fcp,
    lcp: latest(
      Array.map(entriesOf(observed, ContentfulPaintEntrySchema), ({ startTime }) => {
        return startTime;
      }),
    ),
    tbt: totalBlockingTime(observed, fcp),
    ttfb: latest(
      Array.map(observed.navigation, ({ responseStart }) => {
        return responseStart;
      }),
    ),
  };
};

/**
 * The Interaction to Next Paint of what happened after `since`: the longest event of an interaction that started
 * then or later, or zero when no interaction took 16 ms or longer.
 */
export const interactionToNextPaint = (observed: ObservedPerformance, since: number) => {
  return pipe(
    entriesOf(observed, EventEntrySchema),
    Array.filterMap((entry) => {
      return pipe(
        entry,
        Filter.fromPredicate(({ interactionId, startTime }) => {
          return interactionId > 0 && startTime >= since;
        }),
        Result.map(({ duration }) => {
          return duration;
        }),
      );
    }),
    latest,
  );
};

/**
 * Whether a path names a script or a stylesheet.
 */
const isAssetPath = (path: string) => {
  return pipe(path, String.endsWith('.js')) || pipe(path, String.endsWith('.css'));
};

/**
 * The paths of the scripts and stylesheets the page loaded from `origin`, without their query, each once.
 */
const loadedPaths = (observed: ObservedPerformance, origin: string) => {
  return pipe(
    observed.resources,
    Array.filterMap(({ name }) => {
      return pipe(
        name,
        Filter.fromPredicate(String.startsWith(`${origin}/`)),
        Result.map((address) => {
          return pipe(address, String.slice(origin.length), String.split('?'), Array.headNonEmpty);
        }),
        Result.flatMap(Filter.fromPredicate(isAssetPath)),
      );
    }),
    Array.dedupe,
  );
};

/**
 * The paths of the scripts and stylesheets the page loaded from `origin`, without their query, each once, in order.
 */
export const assetPaths = (observed: ObservedPerformance, origin: string) => {
  return Array.sort(loadedPaths(observed, origin), String.Order);
};

/**
 * The path of the Site's entry script, whose `v` query parameter pins it to the build.
 */
const ENTRY_SCRIPT = '/assets/hydrate.js';

/**
 * The build hash an address carries when it is the Site's entry script on `origin`: its `v` query parameter.
 */
const entryBuild = (origin: string) => {
  return (name: string) => {
    return pipe(
      Result.getSuccess(Url.fromString(name)),
      Option.filter((url) => {
        return url.origin === origin && url.pathname === ENTRY_SCRIPT;
      }),
      Option.flatMap((url) => {
        return UrlParams.getFirst(Url.urlParams(url), 'v');
      }),
    );
  };
};

/**
 * The build hash of the Site the page loaded: the `v` query parameter of its `hydrate.js` address, a content hash of the
 * whole build; none when the page loaded no `hydrate.js`.
 */
export const buildHash = (observed: ObservedPerformance, origin: string) => {
  return Array.findFirst(observed.resources, ({ name }) => {
    return entryBuild(origin)(name);
  });
};

/**
 * Decimals a layout shift's score keeps; times keep whole milliseconds.
 */
const SHIFT_PRECISION = 4;

/**
 * The median of each vital over several loads of a page, times in whole milliseconds and the layout shift to four
 * decimals, so the budget does not carry the timer's noise.
 */
export const medianVitals = (loads: readonly [LoadVitals, ...LoadVitals[]]): LoadVitals => {
  /**
   * The median of one vital: the middle one of the sorted values, the upper of the two middle ones for an even count.
   */
  const median = (vital: keyof LoadVitals) => {
    const sorted = Array.sort(
      Array.map(loads, (load) => {
        return load[vital];
      }),
      Number.Order,
    );

    return Option.getOrElse(Array.get(sorted, Math.floor(sorted.length / 2)), () => {
      return Array.headNonEmpty(sorted);
    });
  };

  return {
    cls: Number.round(median('cls'), SHIFT_PRECISION),
    fcp: Math.round(median('fcp')),
    lcp: Math.round(median('lcp')),
    tbt: Math.round(median('tbt')),
    ttfb: Math.round(median('ttfb')),
  };
};
