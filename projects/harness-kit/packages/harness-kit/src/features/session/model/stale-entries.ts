import { Array, Duration, Number, Order, pipe } from 'effect';

/**
 * An entry of a listing with every time (epoch milliseconds) something is known to have written it: its own
 * modification time and those of what it holds. An entry of which no time is known lists none.
 */
export interface ListedEntry {
  readonly modified: readonly number[];
  readonly name: string;
}

/**
 * Which entries of a listing count as stale.
 */
export interface StaleQuestion {
  /**
   * The names that are never stale, whatever their times.
   */
  readonly keep: readonly string[];
  /**
   * How many entries the answer holds at most.
   */
  readonly limit: number;
  /**
   * How long nothing must have written an entry.
   */
  readonly maxAge: Duration.Duration;
  /**
   * The moment the ages are measured at, in epoch milliseconds.
   */
  readonly now: number;
}

/**
 * An entry with the last time something wrote it.
 */
interface DatedEntry {
  readonly name: string;
  readonly written: number;
}

/**
 * Orders entries by the last time something wrote them, the longest ago first.
 */
const byWritten = Order.mapInput(Number.Order, (entry: DatedEntry) => {
  return entry.written;
});

/**
 * The names of the entries of a listing nothing wrote for longer than the given age, the one written longest ago
 * first, cut to the limit. An entry is dated by the latest of its times, so one write inside it keeps it; a kept name,
 * an entry of which no time is known and one whose time lies ahead of the moment are never stale.
 */
export const staleEntries = (listing: readonly ListedEntry[], { keep, limit, maxAge, now }: StaleQuestion): readonly string[] => {
  const oldest = now - Duration.toMillis(maxAge);

  return pipe(
    listing,
    Array.filter((entry) => {
      return !Array.contains(keep, entry.name);
    }),
    Array.flatMap((entry) => {
      return Array.match(entry.modified, {
        onEmpty: Array.empty<DatedEntry>,
        onNonEmpty: (times) => {
          return Array.of<DatedEntry>({
            name: entry.name,
            written: Array.max(times, Number.Order),
          });
        },
      });
    }),
    Array.filter((entry) => {
      return entry.written < oldest;
    }),
    Array.sort(byWritten),
    Array.take(limit),
    Array.map((entry) => {
      return entry.name;
    }),
  );
};
