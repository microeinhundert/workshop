import { Effect } from 'effect';
import { isGenerationPending } from '../domain/generation.ts';
import { requirePollWait } from './guards.ts';
import { domain } from './effects.ts';
import type { GenerationRef } from '../domain/identity.ts';
import type { Operation, TimeSource } from './ports.ts';
import { POLL_CHECK_INTERVAL_MS, POLL_REQUEST_TIMEOUT_MS } from './polling-policy.ts';

export interface PollState {
  id: string;
  draft_id: string;
  status: string;
  polling_url?: string;
  progress?: unknown;
  error?: string | null;
  message?: string;
  result?: {
    available: boolean;
    mime: string;
    size_bytes: number;
    fetch_url: string | null;
  };
  resolution?: string;
}
const canContinue = (state: PollState) =>
  isGenerationPending(state.status) && !!state.polling_url;
function pollingResponse(state: PollState) {
  const active = canContinue(state);
  const summary = state.result
    ? state
    : {
        id: state.id,
        draft_id: state.draft_id,
        status: state.status,
        progress: state.progress ?? null,
        error: state.error ?? null,
        message: state.message ?? null,
      };
  return {
    ...summary,
    polling: {
      continue_polling: active,
      retry_after_seconds: active ? POLL_CHECK_INTERVAL_MS / 1000 : null,
    },
  };
}
export function waitForGeneration(
  ref: GenerationRef,
  seconds: number,
  time: TimeSource,
  check: (ref: GenerationRef, timeout: number) => Operation<PollState>,
) {
  return Effect.gen(function* () {
    yield* domain(() => requirePollWait(seconds));
    if (!seconds) return pollingResponse(yield* check(ref, POLL_REQUEST_TIMEOUT_MS));
    const deadline = (yield* time.millis) + seconds * 1000;
    let state = yield* check(
      ref,
      Math.max(1, Math.min(POLL_REQUEST_TIMEOUT_MS, seconds * 1000)),
    );
    while (canContinue(state)) {
      const delay = Math.min(
        POLL_CHECK_INTERVAL_MS,
        Math.max(0, deadline - (yield* time.millis)),
      );
      if (!delay) break;
      yield* time.sleep(delay);
      const remaining = deadline - (yield* time.millis);
      if (remaining <= 0) break;
      state = yield* check(
        ref,
        Math.max(1, Math.ceil(Math.min(POLL_REQUEST_TIMEOUT_MS, remaining))),
      );
    }
    return pollingResponse(state);
  });
}
