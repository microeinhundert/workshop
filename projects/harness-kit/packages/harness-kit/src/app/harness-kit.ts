// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

/**
 * `@microeinhundert/harness-kit`: the kit's library, each module named once.
 */
export { readCommandLine } from '#src/features/command-line/lib/read-command-line.ts';

export type { CommandLineReading, CommandWord, LineCommand } from '#src/features/command-line/model/command-line-reading.ts';

export { adapterLayer, forgeLayer, trackerLayer } from '#src/features/config/lib/adapter-layers.ts';

export { CONFIG_FILE_NAMES, configPath } from '#src/features/config/lib/config-discovery.ts';

export { configPolicies, loadConfig, type UsableConfig } from '#src/features/config/lib/config-loading.ts';

export { configuredAdapterLayer } from '#src/features/config/lib/configured-adapters.ts';

export { configuredPolicies, PolicySource } from '#src/features/config/lib/policy-source.ts';

export { type BuiltInAdapter, ConfigAdapters, type ConfiguredAdapter, DEFAULT_ADAPTER_TIMEOUT, type ExternalAdapter, FORGE_ADAPTER, TRACKER_ADAPTER } from '#src/features/config/model/config-adapters.ts';

export { type ConfigEntryInput, type ConfigInput, defineConfig, type PolicyEntryInput } from '#src/features/config/model/define-config.ts';

export {
  type AdapterEntry,
  AdapterEntrySchema,
  type BuiltInAdapterEntry,
  BuiltInAdapterEntrySchema,
  type BuiltInAdapterName,
  BuiltInAdapterNameSchema,
  type ConfigEntry,
  type ExternalAdapterEntry,
  ExternalAdapterEntrySchema,
  type HarnessConfig,
  type HarnessConfigInput,
  HarnessConfigSchema,
  type PolicyConstructorName,
  PolicyConstructorNameSchema,
  type PolicyEntry,
} from '#src/features/config/model/harness-config.ts';

export { type ConstructorServices, type PolicyConstructor, policyConstructor, type PolicyConstructorDefinition, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';

export { externalForge } from '#src/features/forge/api/external-forge.ts';

export { type ChangedFile, ChangedFileSchema, ComparisonSchema, type ForgeCommit, ForgeCommitSchema } from '#src/features/forge/model/forge-change-records.ts';

export {
  COMPARE_OPERATION,
  PR_COMMITS_OPERATION,
  PR_FILES_OPERATION,
  PR_GET_OPERATION,
  PR_LIST_OPERATION,
  PR_THREADS_OPERATION,
  PullRequestByBranchSchema,
  PullRequestByNumberSchema,
  REPO_GET_OPERATION,
  WHOAMI_OPERATION,
} from '#src/features/forge/model/forge-operations.ts';

export {
  CommentIdSchema,
  type ForgeComment,
  ForgeCommentSchema,
  type PullRequest,
  PullRequestSchema,
  PullRequestStateSchema,
  PullRequestSummaryCodec,
  PullRequestSummarySchema,
  type ReviewThread,
  ReviewThreadSchema,
  ThreadIdSchema,
} from '#src/features/forge/model/forge-records.ts';

export { ForgeRepositorySchema } from '#src/features/forge/model/forge-repository-records.ts';

export { Forge, type ForgePort } from '#src/features/forge/model/forge.ts';

export { EXTERNAL_POLICY_CONSTRUCTOR } from '#src/features/hook/lib/external-policy-constructor.ts';

export { externalDecision, externalPolicy, type ExternalPolicyDefinition, externalPolicyTimeout } from '#src/features/hook/lib/external-policy.ts';

export { answerHook } from '#src/features/hook/lib/hook-answer.ts';

export { dispatchHook, dispatchUnreadHook } from '#src/features/hook/lib/hook-dispatch.ts';

export { AgentIdSchema, type HookEvent, HookEventSchema, type HookInput, HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

export { DECIDE_OPERATION } from '#src/features/hook/model/decide-operation.ts';

export { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';

export { type ExternalPolicyOptions, ExternalPolicyOptionsSchema } from '#src/features/hook/model/external-policy-options.ts';

export { HookPolicies, type HookPolicyList } from '#src/features/hook/model/hook-policies.ts';

export { appliesTo, type FailMode, FailModeSchema, type Policy, type PolicyId, PolicyIdSchema, providePolicy } from '#src/features/hook/model/policy.ts';

export { mergeDecisions, type Verdict } from '#src/features/hook/model/verdict.ts';

export { type NativePermissions, type PermissionRule, PermissionRuleSchema, type PermissionsConfig, PermissionsConfigSchema, type SandboxConfig, SandboxConfigSchema } from '#src/features/permissions/model/native-permissions.ts';

export { ARGOCD_READ_ONLY, DATABASE_RESETS, GIT_SAFETY, HELM_READ_ONLY, KUBECTL_READ_ONLY, PUBLISHING } from '#src/features/permissions/model/permission-presets.ts';

export { repositoryRoot, sessionFolder } from '#src/features/project/api/repository-root.ts';

export { detectStack, scopeRoot } from '#src/features/project/api/stack-detection.ts';

export { makeProjectResolver } from '#src/features/project/lib/configured-resolver.ts';

export { placePolicy } from '#src/features/project/lib/placed-policy.ts';

export { DEFAULT_STACKS } from '#src/features/project/model/default-stacks.ts';

export { type ConfiguredPolicy, PolicyRoot, type PolicyRootValue, type PolicyServices } from '#src/features/project/model/policy-root.ts';

export { type Project, type ProjectCatalog, type ProjectCatalogInput, ProjectCatalogSchema, ProjectSchema } from '#src/features/project/model/project-catalog.ts';

export { NotListed, ProjectCatalogInvalid, ProjectSourceFailed, type ProjectUnresolved } from '#src/features/project/model/project-failures.ts';

export { RESOLVE_PROJECT_OPERATION } from '#src/features/project/model/project-operations.ts';

export { ProjectResolver, type ProjectResolverApi } from '#src/features/project/model/project-resolver.ts';

export { DEFAULT_PROJECT_SETTINGS, type ProjectIdentity, type ProjectSettings, ProjectSource } from '#src/features/project/model/project-settings.ts';

export { type DetectRule, type PolicyScope, type Stacks } from '#src/features/project/model/stacks.ts';

export { type Checkout } from '#src/features/session/api/git-checkout.ts';

export { SessionState } from '#src/features/session/api/session-state.ts';

export { type SessionCall } from '#src/features/session/api/state-entry.ts';

export { type Objection, type StopCheck, stopCheck } from '#src/features/session/lib/stop-check.ts';

export { recordTouch, sessionTouches, touchPolicy } from '#src/features/session/lib/touches.ts';

export { StateEntryRefused } from '#src/features/session/model/session-failures.ts';

export { stateName } from '#src/features/session/model/state-name.ts';

export { type Touch, TouchSchema } from '#src/features/session/model/touch.ts';

export { externalTracker } from '#src/features/tracker/api/external-tracker.ts';

export { countBySearch, countIssues } from '#src/features/tracker/lib/issue-count.ts';

export { type IssueFields, IssueFieldsSchema } from '#src/features/tracker/model/issue-field-values.ts';

export {
  ACTIVE_SPRINT_OPERATION,
  AddLinkSchema,
  CHILDREN_OPERATION,
  FIELDS_OPERATION,
  FIND_RECENT_OPERATION,
  LINK_OPERATION,
  RANK_OPERATION,
  RankAfterSchema,
  RankBeforeSchema,
  RemoveLinkSchema,
  TRACKER_WHOAMI_OPERATION,
} from '#src/features/tracker/model/tracker-board-operations.ts';

export {
  COUNT_OPERATION,
  CREATE_ISSUE_OPERATION,
  GET_COMMENTS_OPERATION,
  GET_ISSUE_OPERATION,
  SEARCH_OPERATION,
  TRACKER_CAPABILITIES_OPERATION,
  TrackerIssueSchema,
  TRANSITION_OPERATION,
  UPDATE_OPERATION,
} from '#src/features/tracker/model/tracker-operations.ts';

export {
  type AccountId,
  AccountIdSchema,
  type FoundIssue,
  FoundIssueSchema,
  type IssueComment,
  IssueCommentSchema,
  type IssueDetails,
  IssueDetailsSchema,
  type IssueLink,
  IssueLinkSchema,
  type IssueStatus,
  IssueStatusSchema,
  IssueTypeSchema,
  type LinkId,
  LinkIdSchema,
  type Person,
  PersonSchema,
  type Sprint,
  SprintIdSchema,
  SprintSchema,
  type StatusCategory,
  StatusCategorySchema,
  type TrackerCapabilities,
  TrackerCapabilitiesSchema,
} from '#src/features/tracker/model/tracker-records.ts';

export { Tracker, type TrackerCall, type TrackerPort } from '#src/features/tracker/model/tracker.ts';

export { callExternal } from '#src/shared/api/external-call.ts';

export { callOrFallback, listedCall, listedOrFallback, type OperationCall } from '#src/shared/lib/operation-fallback.ts';

export type { AdapterCall, OperationMessageTypes } from '#src/shared/model/adapter-call.ts';

export { HookInputInvalid, HookRefused } from '#src/shared/model/hook-failures.ts';

export { type ExternalFailure, ExternalNotFound, ExternalProtocolViolated, ExternalRefused, ExternalSetupFailed, ExternalTimedOut, ExternalUnsupported } from '#src/shared/model/protocol-failures.ts';

export {
  CAPABILITIES_OPERATION,
  defineOperation,
  type ExternalExecutable,
  type Operation,
  type OperationName,
  OperationNameSchema,
  type OperationRequest,
  type OperationResponse,
  PROTOCOL_VERSION,
  type RefusalKind,
  RefusalKindSchema,
  RefusalResponseSchema,
} from '#src/shared/model/protocol-message.ts';

export { failClosedTeardown } from '@microeinhundert/effect-kit';

export { type ConfigFailure, ConfigInvalid, ConfigLoosened, ConfigNotFound, ConfigUnloadable } from '@microeinhundert/kit-foundation';
