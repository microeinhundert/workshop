import { Context } from 'effect';

import type { CLASSIFY_COMMAND_OPERATION, COMPARE_OPERATION, PR_COMMITS_OPERATION, PR_FILES_OPERATION, PR_GET_OPERATION, PR_LIST_OPERATION, PR_THREADS_OPERATION, REPO_GET_OPERATION, WHOAMI_OPERATION } from '#src/features/forge/model/forge-operations.ts';
import type { AdapterCall } from '#src/shared/model/adapter-call.ts';
import type { CAPABILITIES_OPERATION } from '#src/shared/model/protocol-message.ts';

/**
 * The operations of a forge (`spec.md` §4) the kit reads in v1, each named as its protocol operation in camelCase. A
 * forge that does not support one fails it with `ExternalUnsupported`.
 */
export interface ForgePort {
  readonly capabilities: AdapterCall<typeof CAPABILITIES_OPERATION>;
  readonly classifyCommand: AdapterCall<typeof CLASSIFY_COMMAND_OPERATION>;
  readonly compare: AdapterCall<typeof COMPARE_OPERATION>;
  readonly prCommits: AdapterCall<typeof PR_COMMITS_OPERATION>;
  readonly prFiles: AdapterCall<typeof PR_FILES_OPERATION>;
  readonly prGet: AdapterCall<typeof PR_GET_OPERATION>;
  readonly prList: AdapterCall<typeof PR_LIST_OPERATION>;
  readonly prThreads: AdapterCall<typeof PR_THREADS_OPERATION>;
  readonly repoGet: AdapterCall<typeof REPO_GET_OPERATION>;
  readonly whoami: AdapterCall<typeof WHOAMI_OPERATION>;
}

/**
 * The port of the forge a project's repository lives on: an adapter's layer provides it, such as GitHub
 * (`@microeinhundert/harness-kit/github`). `PolicySource` provides it to every configured Policy, so
 * `Effect.serviceOption(Forge)` there is always `Some`: a configuration without a `forge` adapter, or one whose adapter
 * cannot be built, gets a forge that fails every call with `ExternalSetupFailed`, which a Policy with a default of its
 * own reads as "no forge".
 */
export class Forge extends Context.Service<Forge, ForgePort>()('@microeinhundert/harness-kit/features/forge/model/forge') {}
