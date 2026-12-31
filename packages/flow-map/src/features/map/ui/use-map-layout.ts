import { Array, Function, HashMap, Option, Predicate, Struct, Tuple } from 'effect';
import { type RefObject, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import type { FlowMapDescription } from '#src/features/map/model/flow-map-description.ts';
import { type FlowMapLayout, flowMapLayout } from '#src/features/map/model/flow-map-layout.ts';
import { type PlaceId, placeId } from '#src/features/map/model/place-id.ts';

/**
 * What the browser says about a map: how wide it may be, and how high everything on it is at the width it has.
 */
interface Measured {
  readonly heights: HashMap.HashMap<PlaceId, number>;
  readonly width: number;
}

/**
 * The elements a map is measured by, and where everything on it stands once it is.
 */
interface MapLayout {
  readonly chart: RefObject<HTMLDivElement | null>;
  readonly layout: Option.Option<FlowMapLayout>;
  /**
   * As wide as the map and without any height, so that only another width changes its size.
   */
  readonly ruler: RefObject<HTMLDivElement | null>;
}

/**
 * Everything that has a place on the map: each says which one it is.
 */
const placesIn = (chart: HTMLDivElement) => {
  return Array.fromIterable(chart.querySelectorAll<HTMLElement>('[data-place]'));
};

/**
 * Asks the browser for the sizes.
 */
const measuredIn = (chart: HTMLDivElement, ruler: HTMLDivElement): Measured => {
  return {
    heights: HashMap.fromIterable(
      Array.map(placesIn(chart), (place) => {
        return Tuple.make(placeId(place.dataset.place ?? ''), place.getBoundingClientRect().height);
      }),
    ),
    width: ruler.getBoundingClientRect().width,
  };
};

/**
 * Where everything stands at the sizes the browser gave. What it did not give yet takes no room.
 */
const layoutFor = (description: FlowMapDescription, { heights, width }: Measured) => {
  return flowMapLayout(description, {
    heightOf: (id) => {
      return Option.getOrElse(HashMap.get(heights, id), Function.constant(0));
    },
    width,
  });
};

/**
 * Calls back at once, and whenever the ruler or something on the map changes its size.
 */
const watchSizes = (chart: HTMLDivElement, ruler: HTMLDivElement, onSizes: (measured: Measured) => void) => {
  onSizes(measuredIn(chart, ruler));

  const observer = new ResizeObserver(() => {
    // The browser shows the new sizes right after this, so what follows from them is drawn at once.
    flushSync(() => {
      onSizes(measuredIn(chart, ruler));
    });
  });

  Array.forEach([ruler, ...placesIn(chart)], (element) => {
    observer.observe(element);
  });

  return () => {
    observer.disconnect();
  };
};

/**
 * Keeps everything in its place, whatever moves it: a press that opens a block, another window, the typeface as it
 * arrives, a text that the reader set larger, or another description. Each of them changes the size of the ruler
 * or of a block. The blocks take their width from the ruler, so another width asks for their heights once more.
 */
export const useMapLayout = (description: FlowMapDescription): MapLayout => {
  const chart = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<Option.Option<Measured>>(Option.none);
  const width = Option.getOrUndefined(Option.map(measured, Struct.get('width')));

  useLayoutEffect(() => {
    const element = chart.current;
    const line = ruler.current;

    if (Predicate.isNull(element) || Predicate.isNull(line)) {
      return Function.constVoid;
    }

    return watchSizes(element, line, (sizes) => {
      setMeasured(Option.some(sizes));
    });
  }, [description, width]);

  const layout = useMemo(() => {
    return Option.map(measured, (sizes) => {
      return layoutFor(description, sizes);
    });
  }, [description, measured]);

  return {
    chart,
    layout,
    ruler,
  };
};
