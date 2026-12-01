import { Effect, Function, Layer } from 'effect';

import { CLASSIFY_COMMAND_OPERATION, COMPARE_OPERATION, PR_COMMITS_OPERATION, PR_FILES_OPERATION, PR_GET_OPERATION, PR_LIST_OPERATION, PR_THREADS_OPERATION, REPO_GET_OPERATION, WHOAMI_OPERATION } from '#src/features/forge/model/forge-operations.ts';
import { Forge, type ForgePort } from '#src/features/forge/model/forge.ts';
import { externalAdapterCalls } from '#src/shared/api/external-adapter.ts';
import { CAPABILITIES_OPERATION, type ExternalExecutable } from '#src/shared/model/protocol-message.ts';

/**
 * The forge an executable answers, on the process spawner of the context: its `capabilities` are asked once and every
 * other operation runs only when they list it.
 */
const makeExternalForge = Effect.fn('makeExternalForge')(function* (external: ExternalExecutable) {
  const { capabilities, listed } = yield* externalAdapterCalls(external, CAPABILITIES_OPERATION);

  const port: ForgePort = {
    capabilities: Function.constant(capabilities),
    classifyCommand: listed(CLASSIFY_COMMAND_OPERATION),
    compare: listed(COMPARE_OPERATION),
    prCommits: listed(PR_COMMITS_OPERATION),
    prFiles: listed(PR_FILES_OPERATION),
    prGet: listed(PR_GET_OPERATION),
    prList: listed(PR_LIST_OPERATION),
    prThreads: listed(PR_THREADS_OPERATION),
    repoGet: listed(REPO_GET_OPERATION),
    whoami: listed(WHOAMI_OPERATION),
  };

  return Forge.of(port);
});

/**
 * The `Forge` an executable of the protocol answers (`<executable> <operation>`, `{executable, timeout}`), in any
 * language: one call of the executable per operation, under its timeout, failing with the protocol's failures. It needs
 * a process spawner, such as the one of `NodeServices.layer`.
 */
export const externalForge = (external: ExternalExecutable) => {
  return Layer.effect(Forge, makeExternalForge(external));
};
