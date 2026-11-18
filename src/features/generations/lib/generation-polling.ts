import { Effect } from 'effect';

import { requirePollWait } from '@/features/generations/lib/guards';
import { isGenerationPending } from '@/features/generations/model/generation';
import { POLL_CHECK_INTERVAL_MS, POLL_REQUEST_TIMEOUT_MS } from '@/features/generations/model/polling-policy';
import { isPresentText } from '@/features/generations/model/text';
import { domain } from '@/shared/lib/effects';
import type { GenerationRef } from '@/shared/model/identity';
import type { Operation, TimeSource } from '@/shared/model/ports';

export interface PollState {
  draft_id: string;
  error?: string | null;
  id: string;
  message?: string;
  polling_url?: string;
  progress?: unknown;
  resolution?: string;
  result?: {
    available: boolean;
    fetch_url: string | null;
    mime: string;
    size_bytes: number;
  };
  status: string;
}

type PollCheck = (ref: GenerationRef, timeout: number) => Operation<PollState>;

const canContinue = (state: PollState) => {
  return isGenerationPending(state.status) && isPresentText(state.polling_url);
};

const requestTimeout = (remainingMs: number) => {
  return Math.max(1, Math.ceil(Math.min(POLL_REQUEST_TIMEOUT_MS, remainingMs)));
};

const pollSummary = (state: PollState) => {
  if (state.result !== undefined) {
    return state;
  }
  return {
    draft_id: state.draft_id,
    error: state.error ?? null,
    id: state.id,
    message: state.message ?? null,
    progress: state.progress ?? null,
    status: state.status,
  };
};

const pollingResponse = (state: PollState) => {
  const isActive = canContinue(state);
  return {
    ...pollSummary(state),
    polling: {
      continue_polling: isActive,
      retry_after_seconds: isActive ? POLL_CHECK_INTERVAL_MS / 1000 : null,
    },
  };
};

export const waitForGeneration = (ref: GenerationRef, seconds: number, time: TimeSource, check: PollCheck) => {
  return Effect.gen(function* () {
    yield* domain(() => {
      return requirePollWait(seconds);
    });
    if (seconds === 0) {
      const state = yield* check(ref, POLL_REQUEST_TIMEOUT_MS);
      return pollingResponse(state);
    }
    const deadline = (yield* time.millis) + seconds * 1000;
    let state = yield* check(ref, requestTimeout(seconds * 1000));
    while (canContinue(state)) {
      const delay = Math.min(POLL_CHECK_INTERVAL_MS, Math.max(0, deadline - (yield* time.millis)));
      if (delay === 0) {
        break;
      }
      yield* time.sleep(delay);
      const remaining = deadline - (yield* time.millis);
      if (remaining <= 0) {
        break;
      }
      state = yield* check(ref, requestTimeout(remaining));
    }
    return pollingResponse(state);
  });
};
