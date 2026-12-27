import { Effect, Stream } from 'effect';
import { useEffect, useState } from 'react';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { showSeconds } from '#src/pages/launcher-page/show-time.ts';

/**
 * The moment the Show is at, counted on while it plays from where the Stage last said it was.
 */
export const useCountedSeconds = (transport: Transport): number => {
  const [counted, setCounted] = useState({
    seconds: transport.seconds,
    transport,
  });

  useEffect(() => {
    const counting = new AbortController();

    const counts = Stream.runForEach(showSeconds(transport), (seconds) => {
      return Effect.sync(() => {
        setCounted({
          seconds,
          transport,
        });
      });
    });

    Effect.runFork(counts, {
      signal: counting.signal,
    });

    return () => {
      counting.abort();
    };
  }, [transport]);

  // The last count goes on from what the Stage said before, until the first one from what it says now.
  if (counted.transport !== transport) {
    return transport.seconds;
  }

  return counted.seconds;
};
