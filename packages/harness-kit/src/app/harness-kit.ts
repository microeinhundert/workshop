/**
 * `@studio/harness-kit`: the kit's library, each module named once.
 */
export { CONFIG_FILE_NAMES, configPath } from '#src/features/config/lib/config-discovery.ts';

export { configPolicies, loadConfig, type UsableConfig } from '#src/features/config/lib/config-loading.ts';

export { configuredPolicies, PolicySource } from '#src/features/config/lib/policy-source.ts';

export { type ConfigFailure, ConfigInvalid, ConfigLoosened, ConfigNotFound, ConfigUnloadable } from '#src/features/config/model/config-failures.ts';

export { type ConfigEntry, defineConfig, type HarnessConfig, type HarnessConfigInput, HarnessConfigSchema, type PolicyConstructorName, PolicyConstructorNameSchema, type PolicyEntry } from '#src/features/config/model/harness-config.ts';

export { type ConstructorServices, type PolicyConstructor, policyConstructor, type PolicyConstructorDefinition, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';

export {
  CLASSIFY_COMMAND_OPERATION,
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
  type ChangedFile,
  ChangedFileSchema,
  type CommandKind,
  CommandKindSchema,
  CommentIdSchema,
  ComparisonSchema,
  type ForgeComment,
  ForgeCommentSchema,
  type ForgeCommit,
  ForgeCommitSchema,
  ForgeRepositorySchema,
  type PullRequest,
  PullRequestSchema,
  PullRequestStateSchema,
  PullRequestSummaryCodec,
  PullRequestSummarySchema,
  type ReviewThread,
  ReviewThreadSchema,
  ThreadIdSchema,
} from '#src/features/forge/model/forge-records.ts';

export { Forge, type ForgePort } from '#src/features/forge/model/forge.ts';

export { GIT_CONVENTIONS } from '#src/features/git/model/git-conventions.ts';

export { externalPolicy, type ExternalPolicyDefinition } from '#src/features/hook/lib/external-policy.ts';

export { answerHook } from '#src/features/hook/lib/hook-answer.ts';

export { dispatchHook, dispatchUnreadHook } from '#src/features/hook/lib/hook-dispatch.ts';

export { AgentIdSchema, type HookEvent, HookEventSchema, type HookInput, HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

export { DECIDE_OPERATION } from '#src/features/hook/model/decide-operation.ts';

export { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';

export { HookPolicies, type HookPolicyList } from '#src/features/hook/model/hook-policies.ts';

export { appliesTo, type FailMode, FailModeSchema, type Policy, type PolicyId, PolicyIdSchema, providePolicy } from '#src/features/hook/model/policy.ts';

export { mergeDecisions, type Verdict } from '#src/features/hook/model/verdict.ts';

export { repositoryRoot, sessionFolder } from '#src/features/project/api/repository-root.ts';

export { detectStack, scopeRoot } from '#src/features/project/api/stack-detection.ts';

export { projectResolverFor } from '#src/features/project/lib/configured-resolver.ts';

export { placePolicy } from '#src/features/project/lib/placed-policy.ts';

export { type ConfiguredPolicy, PolicyRoot, type PolicyRootValue, type PolicyServices } from '#src/features/project/model/policy-root.ts';

export { type Project, type ProjectCatalog, type ProjectCatalogInput, ProjectCatalogSchema, ProjectSchema } from '#src/features/project/model/project-catalog.ts';

export { NotListed, ProjectCatalogInvalid, ProjectSourceFailed, type ProjectUnresolved } from '#src/features/project/model/project-failures.ts';

export { RESOLVE_PROJECT_OPERATION } from '#src/features/project/model/project-operations.ts';

export { ProjectResolver, type ProjectResolverApi } from '#src/features/project/model/project-resolver.ts';

export { DEFAULT_PROJECT_SETTINGS, type ProjectIdentity, type ProjectSettings, ProjectSource } from '#src/features/project/model/project-settings.ts';

export { DEFAULT_STACKS, type DetectRule, type PolicyScope, type Stacks } from '#src/features/project/model/stacks.ts';

export { type Checkout } from '#src/features/session/api/git-checkout.ts';

export { SessionState } from '#src/features/session/api/session-state.ts';

export { type SessionCall } from '#src/features/session/api/state-entry.ts';

export { type Objection, type StopCheck, stopCheck } from '#src/features/session/lib/stop-check.ts';

export { recordTouch, sessionTouches, touchPolicy } from '#src/features/session/lib/touches.ts';

export { StateEntryRefused } from '#src/features/session/model/session-failures.ts';

export { stateName } from '#src/features/session/model/state-name.ts';

export { type Touch, TouchSchema } from '#src/features/session/model/touch.ts';

export { countIssues } from '#src/features/tracker/lib/issue-count.ts';

export {
  ACTIVE_SPRINT_OPERATION,
  AddLinkSchema,
  CHILDREN_OPERATION,
  COUNT_OPERATION,
  CREATE_ISSUE_OPERATION,
  FIELDS_OPERATION,
  FIND_RECENT_OPERATION,
  GET_ISSUE_OPERATION,
  LINK_OPERATION,
  RANK_OPERATION,
  RankAfterSchema,
  RankBeforeSchema,
  RemoveLinkSchema,
  SEARCH_OPERATION,
  TRACKER_CAPABILITIES_OPERATION,
  TRACKER_WHOAMI_OPERATION,
  TrackerIssueSchema,
  TRANSITION_OPERATION,
  UPDATE_OPERATION,
} from '#src/features/tracker/model/tracker-operations.ts';

export {
  type AccountId,
  AccountIdSchema,
  type FoundIssue,
  FoundIssueSchema,
  type IssueDetails,
  IssueDetailsSchema,
  type IssueFields,
  IssueFieldsSchema,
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

export { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';

export { callOrFallback, type OperationCall } from '#src/shared/lib/operation-fallback.ts';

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
