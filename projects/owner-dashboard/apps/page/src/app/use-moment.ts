import { type DateTime, Effect, Stream } from 'effect';
import { useEffect, useState } from 'react';

/**
 * The time of the page: the first one, until the moments bring another.
 */
export const useMoment = (first: DateTime.Zoned, moments: Stream.Stream<DateTime.Zoned>): DateTime.Zoned => {
  const [now, setNow] = useState(first);

  useEffect(() => {
    const controller = new AbortController();

    const following = Stream.runForEach(moments, (moment) => {
      return Effect.sync(() => {
        setNow(moment);
      });
    });

    Effect.runFork(following, {
      signal: controller.signal,
    });

    return () => {
      controller.abort();
    };
  }, [moments]);

  return now;
};
