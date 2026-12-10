// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

/**
 * `@microeinhundert/harness-kit/testing`: helpers for a test of a hook, a policy or a whole configuration: payload
 * builders, a standard input that carries a payload, fake layers for the kit's services, and `runHook`, which answers a
 * call as the hook does.
 */
export { checkoutAt, inMemorySessionState } from '#src/features/testing/api/in-memory-session-state.ts';

export { fixedHookPolicies, fixedPolicySource } from '#src/features/testing/lib/fixed-policies.ts';

export { hookInputOf, hookPayload, hookPayloadOf, postToolUseEdit, preToolUse, sessionStartIn, stop } from '#src/features/testing/lib/hook-payloads.ts';

export { type HookRun, runHook } from '#src/features/testing/lib/hook-run.ts';

export { hookStdio } from '#src/shared/lib/hook-stdio.ts';
