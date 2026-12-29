// The functions in this module run inside the browser page, which is sent only the source text of each: it references
// no import, constant or other function of the module and defines its helpers in its own body. The override for the
// `in-page-*.ts` modules in `vite.config.ts` says what else that changes.

/**
 * What tells one state of an entry from another: its ground, where its arrow stands and the line of the ring round it,
 * as CSS computes them.
 */
export interface EntryState {
  readonly arrow: string;
  readonly ground: string;
  readonly ring: string;
}

/**
 * An entry of the first page: how it looks, how many links it has, and at how many of its corners and its middle a
 * press would miss them.
 */
export interface MeasuredEntry {
  readonly links: number;
  readonly look: EntryState;
  readonly uncovered: number;
}

/**
 * Every entry of the first page, with every change of its look that eases in at its end.
 */
export const measureEntries = (): readonly MeasuredEntry[] => {
  document.getAnimations().forEach((animation) => {
    animation.finish();
  });

  /**
   * How far inside the corner of an entry a press is tried, in CSS pixels: past the round of the first and the last.
   */
  const inset = 6;

  /**
   * Whether a press at the point misses the links of the entry, which is brought into view first.
   */
  const misses = (entry: Element) => {
    return ([horizontal, vertical]: readonly [number, number]) => {
      return document.elementFromPoint(horizontal, vertical)?.closest('a')?.closest('.entry') !== entry;
    };
  };

  return [...document.querySelectorAll('.entry')].map((entry) => {
    entry.scrollIntoView({
      block: 'nearest',
    });

    const { bottom, left, right, top } = entry.getBoundingClientRect();
    const link = entry.querySelector('a') ?? entry;
    const arrow = entry.querySelector('.arrow') ?? entry;

    const points: readonly (readonly [number, number])[] = [
      [left + inset, top + inset],
      [right - inset, top + inset],
      [left + inset, bottom - inset],
      [right - inset, bottom - inset],
      [(left + right) / 2, (top + bottom) / 2],
    ];

    return {
      links: entry.querySelectorAll('a').length,
      look: {
        arrow: getComputedStyle(arrow).transform,
        ground: getComputedStyle(entry).backgroundColor,
        ring: getComputedStyle(link, '::after').outlineStyle,
      },
      uncovered: points.filter(misses(entry)).length,
    };
  });
};
