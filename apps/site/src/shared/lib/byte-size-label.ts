import { LookupTable } from '@studio/effect-kit';
import { Array } from 'effect';

/**
 * The units of each system, smallest first, each a `base` times the one before: through the peta units, past which no
 * safe integer of bytes reaches.
 */
const UNIT_SYSTEMS = LookupTable.make({
  binary: {
    base: 1024,
    symbols: ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'],
  },
  decimal: {
    base: 1000,
    symbols: ['B', 'kB', 'MB', 'GB', 'TB', 'PB'],
  },
});

/**
 * The label of a count of `bytes` in the largest unit of `system` it reaches, rounded half up to one decimal without a
 * trailing zero, and in the next unit when it rounds up to a whole one of it (`77.6 KiB`, `1 MiB`, `5.2 MB`, `0 B`),
 * the same text as `ByteSize.format(ByteSize.bytes(bytes), { precision: 1, system })`. Code the browser loads labels
 * sizes with it, since `effect/ByteSize` would add about 1.3 KB gzipped to the bundle the budget holds.
 */
export const byteSizeLabel = (bytes: number, system: 'binary' | 'decimal') => {
  const { base, symbols } = UNIT_SYSTEMS.get(system);

  /**
   * The count in tenths of the unit at `unit`, rounded half up.
   */
  const tenthsIn = (unit: number) => {
    return Math.round((bytes * 10) / base ** unit);
  };

  const reached = Array.filter(symbols, (_symbol, unit) => {
    return unit > 0 && bytes >= base ** unit;
  }).length;

  const unit = reached < symbols.length - 1 && tenthsIn(reached) >= base * 10 ? reached + 1 : reached;

  return `${tenthsIn(unit) / 10} ${symbols[unit]}`;
};
