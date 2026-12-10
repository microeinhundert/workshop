import { Array, DateTime, Duration, Effect, Function, Option, Predicate } from 'effect';

import type { Track } from '#src/shared/lib/snapshot-scan.ts';
import { ProviderBlocks } from '#src/shared/model/provider-blocks.ts';
import { ProviderRateLimited, SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';

/**
 * The failure of a provider that is skipped because it asked to slow down: a rate limit that names how many seconds are
 * left of its wait.
 */
const stillBlocked = (track: Track, message: string, remaining: Duration.Duration) => {
  return SnapshotProviderError.make({
    message,
    provider: track.port.name,
    reason: ProviderRateLimited.make({
      retryAfter: Math.ceil(Duration.toSeconds(remaining)),
    }),
  });
};

/**
 * The track with the rate limit it is still under, when it is under one, so the scan skips it and lists it as
 * rate-limited.
 */
const blockTrack = Effect.fnUntraced(function* (track: Track, now: DateTime.Utc) {
  const providerBlocks = yield* ProviderBlocks;
  const block = yield* providerBlocks.blockOf(track.port.name);

  return Option.match(block, {
    onNone: Function.constant(track),
    onSome: (held) => {
      if (!DateTime.isGreaterThan(held.until, now)) {
        return track;
      }

      return {
        ...track,
        failure: Option.some(stillBlocked(track, held.message, DateTime.distance(now, held.until))),
      };
    },
  });
});

/**
 * The tracks with each provider that is still under a rate limit it asked for marked as failed.
 */
export const applyBlocks = (tracks: readonly Track[], now: DateTime.Utc) => {
  return Effect.forEach(
    tracks,
    (track) => {
      return blockTrack(track, now);
    },
    {
      concurrency: 'unbounded',
    },
  );
};

/**
 * Remembers a provider whose answer was a rate limit that named a wait, until that wait ends.
 */
const rememberBlock = Effect.fnUntraced(function* (failure: SnapshotProviderError, now: DateTime.Utc) {
  const providerBlocks = yield* ProviderBlocks;

  if (!Predicate.isTagged(failure.reason, 'ProviderRateLimited') || Predicate.isUndefined(failure.reason.retryAfter)) {
    return;
  }

  yield* providerBlocks.block(failure.provider, {
    message: failure.message,
    until: DateTime.add(now, {
      seconds: failure.reason.retryAfter,
    }),
  });
});

/**
 * Remembers each provider whose answer was a rate limit that named a wait, until that wait ends.
 */
export const rememberBlocks = (tracks: readonly Track[], now: DateTime.Utc) => {
  const failures = Array.getSomes(
    Array.map(tracks, (track) => {
      return track.failure;
    }),
  );

  return Effect.forEach(
    failures,
    (failure) => {
      return rememberBlock(failure, now);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * The tracks of a scan that were asked, not skipped: those that were not already failed (under a block) when the scan
 * began, after the scan's answers moved them.
 */
export const answeredTracks = (before: readonly Track[], after: readonly Track[]) => {
  return Array.filter(after, (track) => {
    return Array.some(before, (earlier) => {
      return earlier.port.name === track.port.name && Option.isNone(earlier.failure);
    });
  });
};
