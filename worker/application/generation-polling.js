import { isGenerationPending } from '../domain/generation.js';
import { requirePollWait } from './guards.js';
import { POLL_CHECK_INTERVAL_MS, POLL_REQUEST_TIMEOUT_MS } from './polling-policy.js';

const canContinue = (state) => isGenerationPending(state.status) && !!state.polling_url;

function pollingResponse(state) {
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

/** Coordinates bounded status checks; never owns submission or image storage. */
export class GenerationPolling {
  constructor({ clock, check }) {
    this.clock = clock;
    this.check = check;
  }

  async wait(ref, seconds = 0) {
    requirePollWait(seconds);
    if (!seconds)
      return pollingResponse(await this.check(ref, POLL_REQUEST_TIMEOUT_MS));
    const deadline = this.clock.now() + seconds * 1000;
    const remaining = () => Math.max(0, deadline - this.clock.now());
    const timeout = (budget) =>
      Math.max(1, Math.ceil(Math.min(POLL_REQUEST_TIMEOUT_MS, budget)));
    let state = await this.check(ref, timeout(seconds * 1000));
    while (canContinue(state)) {
      const delay = Math.min(POLL_CHECK_INTERVAL_MS, remaining());
      if (!delay) break;
      await this.clock.sleep(delay);
      const budget = remaining();
      if (!budget) break;
      state = await this.check(ref, timeout(budget));
    }
    return pollingResponse(state);
  }
}
