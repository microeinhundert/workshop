/**
 * `@studio/harness-kit`: the kit's library, each module named once.
 */
export { answerHook } from '#src/features/hook/lib/hook-answer.ts';

export { type HookEvent, HookEventSchema, HookPayloadSchema } from '#src/features/hook/model/hook-payload.ts';

export { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';

export { HookInputInvalid } from '#src/shared/model/hook-failures.ts';
