// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Command } from 'effect/cli';

import { CLASSIFY_COMMAND_OPERATION, COMPARE_OPERATION, PR_COMMITS_OPERATION, PR_FILES_OPERATION, PR_GET_OPERATION, PR_LIST_OPERATION, PR_THREADS_OPERATION, REPO_GET_OPERATION, WHOAMI_OPERATION } from '#src/features/forge/model/forge-operations.ts';
import { DECIDE_OPERATION } from '#src/features/hook/model/decide-operation.ts';
import { RESOLVE_PROJECT_OPERATION } from '#src/features/project/model/project-operations.ts';
import { ACTIVE_SPRINT_OPERATION, CHILDREN_OPERATION, FIELDS_OPERATION, FIND_RECENT_OPERATION, LINK_OPERATION, RANK_OPERATION, TRACKER_WHOAMI_OPERATION } from '#src/features/tracker/model/tracker-board-operations.ts';
import { COUNT_OPERATION, CREATE_ISSUE_OPERATION, GET_COMMENTS_OPERATION, GET_ISSUE_OPERATION, SEARCH_OPERATION, TRACKER_CAPABILITIES_OPERATION, TRANSITION_OPERATION, UPDATE_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import { printProtocolSchemas } from '#src/shared/lib/protocol-schema-print.ts';
import { CAPABILITIES_OPERATION } from '#src/shared/model/protocol-message.ts';
import type { ProtocolContracts } from '#src/shared/model/protocol-schema.ts';

/**
 * Every operation the kit calls an external executable with, by the contract that answers it: the `capabilities` every
 * adapter answers, an external Policy's `decide`, the tracker's and the forge's operations (a tracker's `capabilities`
 * with the fields it adds), and a project source command's `resolve_project`.
 */
export const PROTOCOL_CONTRACTS: ProtocolContracts = {
  adapter: [CAPABILITIES_OPERATION],
  forge: [CAPABILITIES_OPERATION, PR_GET_OPERATION, PR_LIST_OPERATION, PR_THREADS_OPERATION, PR_FILES_OPERATION, COMPARE_OPERATION, PR_COMMITS_OPERATION, REPO_GET_OPERATION, WHOAMI_OPERATION, CLASSIFY_COMMAND_OPERATION],
  policy: [DECIDE_OPERATION],
  project: [RESOLVE_PROJECT_OPERATION],
  tracker: [
    TRACKER_CAPABILITIES_OPERATION,
    COUNT_OPERATION,
    SEARCH_OPERATION,
    GET_ISSUE_OPERATION,
    GET_COMMENTS_OPERATION,
    CREATE_ISSUE_OPERATION,
    UPDATE_OPERATION,
    TRANSITION_OPERATION,
    LINK_OPERATION,
    CHILDREN_OPERATION,
    FIND_RECENT_OPERATION,
    RANK_OPERATION,
    ACTIVE_SPRINT_OPERATION,
    FIELDS_OPERATION,
    TRACKER_WHOAMI_OPERATION,
  ],
};

/**
 * `protocol schema`: prints the JSON Schemas of the executable protocol, for an external Policy or adapter written in
 * another language.
 */
const schemaCommand = Command.make('schema', {}, () => {
  return printProtocolSchemas(PROTOCOL_CONTRACTS);
}).pipe(Command.withDescription('Print the JSON Schemas of the messages external Policies and adapters exchange with the kit'));

/**
 * `protocol`: the executable protocol of external Policies and adapters.
 */
export const protocolCommand = Command.make('protocol').pipe(Command.withDescription('The protocol of external Policies and adapters: `<executable> <operation>`, one JSON object in and one out'), Command.withSubcommands([schemaCommand]));
