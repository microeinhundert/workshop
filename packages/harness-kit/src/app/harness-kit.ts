/**
 * `@studio/harness-kit`: the kit's library, each module named once.
 */
export { CONFIG_FILE_NAMES, configPath } from '#src/features/config/lib/config-discovery.ts';

export { configPolicies } from '#src/features/config/lib/config-loading.ts';

export { configuredPolicies, PolicySource } from '#src/features/config/lib/policy-source.ts';

export { type ConfigFailure, ConfigInvalid, ConfigLoosened, ConfigNotFound, ConfigUnloadable } from '#src/features/config/model/config-failures.ts';

export { type ConfigEntry, defineConfig, type HarnessConfig, type HarnessConfigInput, HarnessConfigSchema, type PolicyConstructorName, PolicyConstructorNameSchema, type PolicyEntry } from '#src/features/config/model/harness-config.ts';

export { type PolicyConstructor, policyConstructor, type PolicyConstructorDefinition, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';

export { answerHook } from '#src/features/hook/lib/hook-answer.ts';

export { dispatchHook, dispatchUnreadHook } from '#src/features/hook/lib/hook-dispatch.ts';

export { AgentIdSchema, type HookEvent, HookEventSchema, type HookInput, HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

export { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';

export { HookPolicies, type HookPolicyList } from '#src/features/hook/model/hook-policies.ts';

export { appliesTo, type FailMode, FailModeSchema, type Policy, type PolicyId, PolicyIdSchema } from '#src/features/hook/model/policy.ts';

export { mergeDecisions, type Verdict } from '#src/features/hook/model/verdict.ts';

export { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';

export { HookInputInvalid, HookRefused } from '#src/shared/model/hook-failures.ts';
