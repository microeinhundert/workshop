import { DateTime, Duration, Function, Stream } from 'effect';

/**
 * The time where the reader is, now and again every minute, which keeps true what the page tells from now.
 */
export const moments: Stream.Stream<DateTime.Zoned, never, DateTime.CurrentTimeZone> = Stream.mapEffect(Stream.tick(Duration.minutes(1)), Function.constant(DateTime.nowInCurrentZone));
