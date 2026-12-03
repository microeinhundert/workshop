import { Context } from 'effect';

import type { ACTIVE_SPRINT_OPERATION, CHILDREN_OPERATION, FIELDS_OPERATION, FIND_RECENT_OPERATION, LINK_OPERATION, RANK_OPERATION, TRACKER_WHOAMI_OPERATION } from '#src/features/tracker/model/tracker-board-operations.ts';
import type { COUNT_OPERATION, CREATE_ISSUE_OPERATION, GET_COMMENTS_OPERATION, GET_ISSUE_OPERATION, SEARCH_OPERATION, TRACKER_CAPABILITIES_OPERATION, TRANSITION_OPERATION, UPDATE_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import type { AdapterCall, OperationMessageTypes } from '#src/shared/model/adapter-call.ts';

/**
 * A call of the given tracker operation: its input to its output, failing as an external call of the protocol does, so
 * an in-process adapter and an executable fail alike and `not_found` stays `ExternalNotFound`.
 */
export type TrackerCall<Definition extends OperationMessageTypes> = AdapterCall<Definition>;

/**
 * The operations of a tracker (`spec.md` §4), each named as its protocol operation in camelCase. A tracker that does
 * not support one fails it with `ExternalUnsupported`.
 */
export interface TrackerPort {
  readonly activeSprint: TrackerCall<typeof ACTIVE_SPRINT_OPERATION>;
  readonly capabilities: TrackerCall<typeof TRACKER_CAPABILITIES_OPERATION>;
  readonly children: TrackerCall<typeof CHILDREN_OPERATION>;
  readonly count: TrackerCall<typeof COUNT_OPERATION>;
  readonly createIssue: TrackerCall<typeof CREATE_ISSUE_OPERATION>;
  readonly fields: TrackerCall<typeof FIELDS_OPERATION>;
  readonly findRecent: TrackerCall<typeof FIND_RECENT_OPERATION>;
  readonly getComments: TrackerCall<typeof GET_COMMENTS_OPERATION>;
  readonly getIssue: TrackerCall<typeof GET_ISSUE_OPERATION>;
  readonly link: TrackerCall<typeof LINK_OPERATION>;
  readonly rank: TrackerCall<typeof RANK_OPERATION>;
  readonly search: TrackerCall<typeof SEARCH_OPERATION>;
  readonly transition: TrackerCall<typeof TRANSITION_OPERATION>;
  readonly update: TrackerCall<typeof UPDATE_OPERATION>;
  readonly whoami: TrackerCall<typeof TRACKER_WHOAMI_OPERATION>;
}

/**
 * The port of the issue tracker a project uses: an adapter's layer provides it, such as GitHub Issues
 * (`@microeinhundert/harness-kit/github`) or Jira (`@microeinhundert/harness-kit/jira`).
 */
export class Tracker extends Context.Service<Tracker, TrackerPort>()('@microeinhundert/harness-kit/features/tracker/model/tracker') {}
