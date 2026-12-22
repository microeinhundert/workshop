import { DigitsNumberSchema } from '@microeinhundert/effect-kit';
import { Clock, Duration, Effect, Option, Schema } from 'effect';

import { SessionState } from '#src/features/session/api/session-state.ts';
import type { StopInput } from '#src/features/session/lib/stop-check.ts';
import type { Touch } from '#src/features/session/model/touch.ts';

/**
 * The folder of the session state that remembers a branch found with a pull request, and when.
 */
const SEEN = 'pr-seen';

/**
 * The name of a branch's entry in the seen cache.
 */
const seenEntry = (touch: Touch) => {
  return SessionState.use((sessionState) => {
    return sessionState.keyed(SEEN, `${touch.root}\n${touch.branch}`);
  });
};

/**
 * Reads the time an entry records, in milliseconds since the epoch.
 */
const decodeTime = Schema.decodeOption(DigitsNumberSchema);

/**
 * Whether the branch was found with a pull request within the last minutes.
 */
export const recentlySeen = Effect.fnUntraced(function* (input: StopInput, touch: Touch, minutes: number) {
  const sessionState = yield* SessionState;
  const entry = yield* seenEntry(touch);
  const seen = yield* sessionState.read(input, entry);
  const now = yield* Clock.currentTimeMillis;
  const valid = Duration.toMillis(Duration.minutes(minutes));

  return Option.exists(Option.flatMap(seen, decodeTime), (at) => {
    return now - at < valid;
  });
});

/**
 * Remembers that the branch has a pull request, so the next stops ask the forge nothing.
 */
export const rememberSeen = Effect.fnUntraced(function* (input: StopInput, touch: Touch) {
  const sessionState = yield* SessionState;
  const entry = yield* seenEntry(touch);
  const now = yield* Clock.currentTimeMillis;

  yield* sessionState.write(input, entry, `${now}`);
});
